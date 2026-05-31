package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"time"

	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/chore/v1"
	pbHousehold "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
	"github.com/gin-gonic/gin"
)

func marshalFreeSlots(slots map[string][]int) (string, error) {
	if len(slots) == 0 {
		return "{}", nil
	}
	raw, err := json.Marshal(slots)
	return string(raw), err
}

func (h *GatewayHandler) CreateChore(c *gin.Context) {
	var req pb.CreateChoreRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	req.HouseholdId = householdID

	res, err := h.choreClient.CreateChore(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// CreateChore triggers a schedule regeneration internally — notify everyone
	// else so they know their assignments may have changed.
	var callerID int64
	if uid, ok := c.Get("userID"); ok {
		callerID = int64(uid.(uint))
	}
	h.fanOutScheduleChanged(c.Request.Context(), householdID, callerID, "new chore added: "+req.Name)

	c.JSON(http.StatusCreated, res)
}

func (h *GatewayHandler) GetHouseholdChores(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	req := pb.GetHouseholdChoresRequest{
		HouseholdId: householdID,
	}

	res, err := h.choreClient.GetHouseholdChores(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) GetSchedule(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	week := c.Query("week")

	if week == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "week query parameter is required"})
		return
	}

	req := pb.GetScheduleRequest{
		HouseholdId: householdID,
		Week:        week,
	}

	res, err := h.choreClient.GetSchedule(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) SetUserAvailability(c *gin.Context) {
	var body struct {
		FreeSlots map[string][]int `json:"free_slots"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	slotsJSON, _ := marshalFreeSlots(body.FreeSlots)

	res, err := h.choreClient.SetUserAvailability(c.Request.Context(), &pb.SetUserAvailabilityRequest{
		Schedule: &pb.UserSchedule{
			UserId:        int64(userID.(uint)),
			HouseholdId:   householdID,
			FreeSlotsJson: slotsJSON,
		},
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Availability changes can redistribute existing chores — notify the others.
	h.fanOutScheduleChanged(c.Request.Context(), householdID, int64(userID.(uint)), "a housemate updated their availability")

	c.JSON(http.StatusOK, res)
}

// SetMySchedule stores the authenticated user's schedule preferences without
// requiring a household. household_id is stored as 0 (global/onboarding preference).
func (h *GatewayHandler) SetMySchedule(c *gin.Context) {
	var body struct {
		FreeSlots map[string][]int `json:"free_slots"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	slotsJSON, _ := marshalFreeSlots(body.FreeSlots)

	res, err := h.choreClient.SetUserAvailability(c.Request.Context(), &pb.SetUserAvailabilityRequest{
		Schedule: &pb.UserSchedule{
			UserId:        int64(userID.(uint)),
			HouseholdId:   0, // 0 = global onboarding preference, no household yet
			FreeSlotsJson: slotsJSON,
		},
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

// GetMySchedule returns the authenticated user's stored availability schedule (household_id = 0).
// Returns {"free_slots": {}} if the user has not configured one yet.
func (h *GatewayHandler) GetMySchedule(c *gin.Context) {
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	res, err := h.choreClient.GetMySchedule(c.Request.Context(), &pb.GetMyScheduleRequest{
		UserId: int64(userID.(uint)),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	freeSlots := map[string][]int{}
	if res.FreeSlotsJson != "" {
		_ = json.Unmarshal([]byte(res.FreeSlotsJson), &freeSlots)
	}
	c.JSON(http.StatusOK, gin.H{"free_slots": freeSlots})
}

func (h *GatewayHandler) UpdateChore(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	choreID, _ := strconv.ParseInt(c.Param("chore_id"), 10, 64)

	var body struct {
		Name           string `json:"name"`
		Description    string `json:"description"`
		Difficulty     int32  `json:"difficulty"`
		Frequency      string `json:"frequency"`
		TimesPerPeriod int32  `json:"times_per_period"`
		Icon           string `json:"icon"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	res, err := h.choreClient.UpdateChore(c.Request.Context(), &pb.UpdateChoreRequest{
		Id:             choreID,
		HouseholdId:    householdID,
		Name:           body.Name,
		Description:    body.Description,
		Difficulty:     body.Difficulty,
		Frequency:      body.Frequency,
		TimesPerPeriod: body.TimesPerPeriod,
		Icon:           body.Icon,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) DeleteChore(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	choreID, _ := strconv.ParseInt(c.Param("chore_id"), 10, 64)

	_, err := h.choreClient.DeleteChore(c.Request.Context(), &pb.DeleteChoreRequest{
		Id:          choreID,
		HouseholdId: householdID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *GatewayHandler) GenerateSchedule(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)

	week := c.Query("week")
	if week == "" {
		y, w := time.Now().ISOWeek()
		week = fmt.Sprintf("%d-W%02d", y, w)
	}

	// Fetch household members so the scheduler can assign chores even when no
	// user_schedules have been configured yet.
	hhRes, err := h.householdClient.GetHousehold(c.Request.Context(), &pbHousehold.GetHouseholdRequest{
		HouseholdId: householdID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var memberIDs []int64
	for _, m := range hhRes.Household.Members {
		memberIDs = append(memberIDs, m.Id)
	}

	res, err := h.choreClient.GenerateSchedule(c.Request.Context(), &pb.GenerateScheduleRequest{
		HouseholdId: householdID,
		Week:        week,
		MemberIds:   memberIDs,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) CompleteChore(c *gin.Context) {
	assignmentID, _ := strconv.ParseInt(c.Param("assignment_id"), 10, 64)

	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	req := pb.CompleteChoreRequest{
		AssignmentId: assignmentID,
		UserId:       int64(userID.(uint)),
	}

	res, err := h.choreClient.CompleteChore(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	h.notify(c.Request.Context(), int64(userID.(uint)),
		"chore_completed",
		"Chore marked as done",
		"You completed assignment #"+strconv.FormatInt(assignmentID, 10),
	)

	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) SubmitChoreFeedback(c *gin.Context) {
	choreID, _ := strconv.ParseInt(c.Param("chore_id"), 10, 64)

	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	var body struct {
		Rating          int32 `json:"rating"`           // -1 or 1
		DurationMinutes int32 `json:"duration_minutes"` // 0 = skipped
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	res, err := h.choreClient.SubmitFeedback(c.Request.Context(), &pb.SubmitFeedbackRequest{
		ChoreId:         choreID,
		UserId:          int64(userID.(uint)),
		Rating:          body.Rating,
		DurationMinutes: body.DurationMinutes,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) UncompleteChore(c *gin.Context) {
	assignmentID, _ := strconv.ParseInt(c.Param("assignment_id"), 10, 64)

	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	req := pb.UncompleteChoreRequest{
		AssignmentId: assignmentID,
		UserId:       int64(userID.(uint)),
	}

	res, err := h.choreClient.UncompleteChore(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

// GetFairnessScores returns per-member fairness scores over the last N days
// (default 28). N can be overridden via ?days=42.
//
// Response includes both raw share + ratio and member names so the frontend
// can render the widget without a follow-up household call.
func (h *GatewayHandler) GetFairnessScores(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)

	days := 28
	if q := c.Query("days"); q != "" {
		if parsed, err := strconv.Atoi(q); err == nil && parsed > 0 && parsed <= 365 {
			days = parsed
		}
	}

	// Fetch household members so we know the denominator (everyone counts, even
	// members who completed nothing this period).
	if h.householdClient == nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "household client unavailable"})
		return
	}
	householdRes, err := h.householdClient.GetHousehold(c.Request.Context(), &pbHousehold.GetHouseholdRequest{
		HouseholdId: householdID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	memberIDs := make([]int64, 0, len(householdRes.Household.Members))
	memberName := make(map[int64]string, len(householdRes.Household.Members))
	for _, m := range householdRes.Household.Members {
		memberIDs = append(memberIDs, m.Id)
		name := m.Name
		if name == "" {
			name = m.Email
		}
		memberName[m.Id] = name
	}

	since := time.Now().AddDate(0, 0, -days)
	res, err := h.choreClient.GetFairnessScores(c.Request.Context(), &pb.GetFairnessScoresRequest{
		HouseholdId: householdID,
		MemberIds:   memberIDs,
		SinceDay:    since.Format("2006-01-02"),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	type scoreOut struct {
		UserID            int64   `json:"user_id"`
		Name              string  `json:"name"`
		CompletedDuration int32   `json:"completed_duration"`
		CompletedCount    int32   `json:"completed_count"`
		Share             float64 `json:"share"`
		FairShare         float64 `json:"fair_share"`
		Ratio             float64 `json:"ratio"`
	}
	out := make([]scoreOut, 0, len(res.Scores))
	for _, s := range res.Scores {
		out = append(out, scoreOut{
			UserID:            s.UserId,
			Name:              memberName[s.UserId],
			CompletedDuration: s.CompletedDifficulty, // proto field reused for duration
			CompletedCount:    s.CompletedCount,
			Share:             s.Share,
			FairShare:         s.FairShare,
			Ratio:             s.Ratio,
		})
	}

	c.JSON(http.StatusOK, gin.H{
		"household_id":   householdID,
		"since_day":      res.SinceDay,
		"days":           days,
		"total_duration": res.TotalDifficulty, // proto field reused for duration
		"scores":         out,
	})
}
