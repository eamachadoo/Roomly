package handlers

import (
	"fmt"
	"net/http"
	"strconv"
	"time"

	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/chore/v1"
	pbHousehold "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
	"github.com/gin-gonic/gin"
)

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
	var req pb.SetUserAvailabilityRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)

	// Ensure the user can only set their own availability
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	if req.Schedule == nil {
		req.Schedule = &pb.UserSchedule{}
	}
	req.Schedule.UserId = int64(userID.(uint))
	req.Schedule.HouseholdId = householdID

	res, err := h.choreClient.SetUserAvailability(c.Request.Context(), &req)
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
