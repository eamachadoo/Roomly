package handlers

import (
	"context"

	pbHousehold "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
)

const scheduleChangedNotificationType = "schedule_changed"

// fanOutScheduleChanged sends a "schedule_changed" notification to every
// member of the household EXCEPT the user who triggered the change
// (typically the authenticated caller). `reason` is a short human-readable
// phrase explaining WHY the schedule changed and is appended to the body.
//
// Best-effort: if the household lookup fails or the notification client is
// nil, this is a no-op — the underlying action (chore creation, availability
// change, member join) has already succeeded and shouldn't be reverted.
func (h *GatewayHandler) fanOutScheduleChanged(
	ctx context.Context,
	householdID int64,
	excludeUserID int64,
	reason string,
) {
	if h.householdClient == nil || h.notificationClient == nil {
		return
	}
	hhRes, err := h.householdClient.GetHousehold(ctx, &pbHousehold.GetHouseholdRequest{
		HouseholdId: householdID,
	})
	if err != nil || hhRes.Household == nil {
		return
	}
	body := "Your chore schedule was updated"
	if reason != "" {
		body = body + ": " + reason
	}
	for _, m := range hhRes.Household.Members {
		if m.Id == excludeUserID {
			continue
		}
		h.notify(ctx, m.Id, scheduleChangedNotificationType, "Schedule updated", body)
	}
}
