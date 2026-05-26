package handlers

import (
	"fmt"
	"net/http"
	"strconv"
	"time"

	pbChore "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/chore/v1"
	pbNotif "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/notification/v1"
	"github.com/gin-gonic/gin"
)

const (
	maxOverdueNotifsPerUserPerDay = 2
	overdueNotificationType       = "chore_overdue"
)

// CheckOverdueChores scans yesterday's incomplete assignments for this household,
// picks the top 2 (by difficulty) per assignee, and creates one "chore_overdue"
// notification per (user, assignment) that doesn't already have one today.
//
// Responds with the count of notifications created and skipped (idempotent).
func (h *GatewayHandler) CheckOverdueChores(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)

	// "Yesterday" = the calendar day before today (UTC). before_day = today, so
	// the chore service returns assignments with day < today.
	now := time.Now().UTC()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	yesterday := today.AddDate(0, 0, -1)

	res, err := h.choreClient.GetOverdueAssignments(c.Request.Context(), &pbChore.GetOverdueAssignmentsRequest{
		HouseholdId: householdID,
		BeforeDay:   today.Format("2006-01-02"),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Filter to *only yesterday* per product decision.
	var items []overdueItem
	for _, o := range res.Overdue {
		if o.Assignment == nil {
			continue
		}
		day, parseErr := time.Parse("2006-01-02", o.Assignment.Day)
		if parseErr != nil {
			continue
		}
		if !day.Equal(yesterday) {
			continue
		}
		items = append(items, overdueItem{
			AssignmentID: o.Assignment.Id,
			UserID:       o.Assignment.AssignedToUserId,
			ChoreID:      o.Assignment.ChoreId,
			ChoreName:    o.ChoreName,
			Difficulty:   o.Difficulty,
		})
	}

	picks := pickTopOverduePerUser(items, maxOverdueNotifsPerUserPerDay)

	createdCount, skippedCount := 0, 0
	for _, p := range picks {
		// Idempotency: skip if a chore_overdue notification already exists today for this assignment.
		existing, err := h.notificationClient.GetByTypeAndEntity(c.Request.Context(), &pbNotif.GetByTypeAndEntityRequest{
			UserId:   p.UserID,
			Type:     overdueNotificationType,
			EntityId: p.AssignmentID,
			Since:    today.Format(time.RFC3339),
		})
		if err == nil && existing != nil && len(existing.Notifications) > 0 {
			skippedCount++
			continue
		}

		title := "Tarefa em atraso"
		body := fmt.Sprintf("Ainda não marcaste como feita: %s", p.ChoreName)
		h.notifyWithEntity(c.Request.Context(), p.UserID, overdueNotificationType, p.AssignmentID, title, body)
		createdCount++
	}

	c.JSON(http.StatusOK, gin.H{
		"checked_day": yesterday.Format("2006-01-02"),
		"candidates":  len(picks),
		"created":     createdCount,
		"skipped":     skippedCount,
	})
}
