package handlers

import (
	"fmt"
	"net/http"
	"strconv"
	"time"

	pbFinance "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/finance/v1"
	pbNotif "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/notification/v1"
	"github.com/gin-gonic/gin"
)

const (
	debtAgingNotificationType = "debt_aging"
	defaultAgingThresholdDays = 7
)

// CheckAgingDebts is the cron-style endpoint that asks the finance service for
// debts whose oldest expense is older than ?days=N (default 7) and creates one
// "debt_aging" notification per (debtor, creditor) pair per day.
//
// Idempotency: for each debt we look up existing notifications of the same type
// addressed to the debtor with EntityId = creditor since today's midnight (UTC).
// If one exists, we skip creating a duplicate.
func (h *GatewayHandler) CheckAgingDebts(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)

	days := defaultAgingThresholdDays
	if q := c.Query("days"); q != "" {
		if parsed, err := strconv.Atoi(q); err == nil && parsed > 0 && parsed <= 365 {
			days = parsed
		}
	}

	now := time.Now().UTC()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)

	res, err := h.financeClient.GetAgingDebts(c.Request.Context(), &pbFinance.GetAgingDebtsRequest{
		HouseholdId:   householdID,
		Now:           now.Format(time.RFC3339),
		ThresholdDays: int32(days),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	createdCount, skippedCount := 0, 0
	for _, d := range res.Debts {
		// Idempotency: skip if an identical debt_aging notification was already
		// dispatched today for the same (debtor → creditor) pair.
		if h.notificationClient != nil {
			existing, lookupErr := h.notificationClient.GetByTypeAndEntity(c.Request.Context(), &pbNotif.GetByTypeAndEntityRequest{
				UserId:   d.DebtorUserId,
				Type:     debtAgingNotificationType,
				EntityId: d.CreditorUserId,
				Since:    today.Format(time.RFC3339),
			})
			if lookupErr == nil && existing != nil && len(existing.Notifications) > 0 {
				skippedCount++
				continue
			}
		}

		title := "Outstanding debt"
		body := fmt.Sprintf("You still owe %.2f € to user #%d", d.Amount, d.CreditorUserId)
		h.notifyWithEntity(c.Request.Context(), d.DebtorUserId, debtAgingNotificationType, d.CreditorUserId, title, body)
		createdCount++
	}

	c.JSON(http.StatusOK, gin.H{
		"checked_day":    today.Format("2006-01-02"),
		"threshold_days": days,
		"candidates":     len(res.Debts),
		"created":        createdCount,
		"skipped":        skippedCount,
	})
}
