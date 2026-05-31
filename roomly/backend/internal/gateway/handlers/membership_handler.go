package handlers

import (
	"fmt"
	"net/http"
	"strconv"

	pbHousehold "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
	"github.com/gin-gonic/gin"
)

const (
	memberLeftNotificationType    = "member_left"
	youWereRemovedNotificationType = "you_were_removed"
)

// LeaveHousehold removes the authenticated user from the household and fans
// out a "member_left" notification to every remaining member. The leaver does
// not get a notification.
func (h *GatewayHandler) LeaveHousehold(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	leaverID := int64(userID.(uint))

	// Snapshot the membership BEFORE the leave so we know who to notify and what
	// name to display for the leaver. Failure to fetch the membership shouldn't
	// block the leave itself (the user can still leave; we just lose the notif).
	var leaverName string
	var recipients []int64
	if h.householdClient != nil {
		hhRes, hhErr := h.householdClient.GetHousehold(c.Request.Context(), &pbHousehold.GetHouseholdRequest{
			HouseholdId: householdID,
		})
		if hhErr == nil && hhRes.Household != nil {
			for _, m := range hhRes.Household.Members {
				if m.Id == leaverID {
					leaverName = m.Name
					if leaverName == "" {
						leaverName = m.Email
					}
					continue
				}
				recipients = append(recipients, m.Id)
			}
		}
	}

	res, err := h.householdClient.LeaveHousehold(c.Request.Context(), &pbHousehold.LeaveHouseholdRequest{
		HouseholdId: householdID,
		UserId:      leaverID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	body := fmt.Sprintf("%s left the household", displayName(leaverName, leaverID))
	for _, recipientID := range recipients {
		h.notify(c.Request.Context(), recipientID, memberLeftNotificationType, "A housemate left", body)
	}

	c.JSON(http.StatusOK, res)
}

// RemoveMember removes the target user (URL :user_id) from the household. The
// authenticated caller must be the household owner (enforced downstream by the
// household service). On success, remaining members get "member_left" and the
// removed user gets "you_were_removed".
func (h *GatewayHandler) RemoveMember(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	targetID, _ := strconv.ParseInt(c.Param("user_id"), 10, 64)
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	ownerID := int64(userID.(uint))

	var targetName, householdName string
	var recipients []int64
	if h.householdClient != nil {
		hhRes, hhErr := h.householdClient.GetHousehold(c.Request.Context(), &pbHousehold.GetHouseholdRequest{
			HouseholdId: householdID,
		})
		if hhErr == nil && hhRes.Household != nil {
			householdName = hhRes.Household.Name
			for _, m := range hhRes.Household.Members {
				if m.Id == targetID {
					targetName = m.Name
					if targetName == "" {
						targetName = m.Email
					}
					continue
				}
				if m.Id == ownerID {
					continue // skip the owner; they triggered the action
				}
				recipients = append(recipients, m.Id)
			}
		}
	}

	res, err := h.householdClient.RemoveMember(c.Request.Context(), &pbHousehold.RemoveMemberRequest{
		HouseholdId:  householdID,
		OwnerUserId:  ownerID,
		TargetUserId: targetID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	body := fmt.Sprintf("%s was removed from the household", displayName(targetName, targetID))
	for _, recipientID := range recipients {
		h.notify(c.Request.Context(), recipientID, memberLeftNotificationType, "A housemate left", body)
	}

	// Let the removed user know.
	removedBody := "You were removed from "
	if householdName != "" {
		removedBody += householdName
	} else {
		removedBody += fmt.Sprintf("household #%d", householdID)
	}
	h.notify(c.Request.Context(), targetID, youWereRemovedNotificationType, "Removed from household", removedBody)

	c.JSON(http.StatusOK, res)
}

func displayName(name string, id int64) string {
	if name != "" {
		return name
	}
	return fmt.Sprintf("User #%d", id)
}
