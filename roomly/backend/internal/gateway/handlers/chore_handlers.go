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

func (h *GatewayHandler) UpdateChore(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	choreID, _ := strconv.ParseInt(c.Param("chore_id"), 10, 64)

	var body struct {
		Name           string `json:"name"`
		Description    string `json:"description"`
		Difficulty     int32  `json:"difficulty"`
		Frequency      string `json:"frequency"`
		TimesPerPeriod int32  `json:"times_per_period"`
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
