package handlers

import (
	"fmt"
	"net/http"
	"strconv"
	"time"

	pbHousehold "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
	pbNotif "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/notification/v1"
	pbShopping "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/shopping/v1"
	"github.com/gin-gonic/gin"
)

const goingShoppingNotificationType = "going_shopping"

// AnnounceGoingShopping lets the authenticated user signal "I'm going to the
// supermarket" — fans out a "going_shopping" notification to every other
// household member with the shopper's name and the current item count.
//
// Idempotent per shopper per day: a second tap on the same day is a no-op
// (HTTP 200, zero new notifications) so housemates aren't spammed.
//
// Endpoint: POST /households/:household_id/shopping/going
func (h *GatewayHandler) AnnounceGoingShopping(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	shopperID := int64(userID.(uint))

	// Fetch the shopping list first — if shopping service is unhealthy, fail
	// loudly rather than send half-baked notifications.
	if h.shoppingClient == nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "shopping client unavailable"})
		return
	}
	itemsRes, err := h.shoppingClient.GetShoppingItems(c.Request.Context(), &pbShopping.GetShoppingItemsRequest{
		HouseholdId: householdID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	itemCount := len(itemsRes.GetItems())

	// Idempotency: per shopper per day. EntityId = shopper user_id so two
	// different housemates announcing on the same day each get their own
	// notification fan-out, but a single user re-tapping is silenced.
	today := time.Now().UTC()
	midnight := time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, time.UTC)
	if h.notificationClient != nil {
		// Check against any recipient — they all share the same EntityId. Using
		// shopperID itself as the lookup UserId is wrong (the shopper won't have
		// the row); pick any member that's not the shopper. We're going to need
		// the household for the recipient list anyway, so look that up first.
	}

	// Snapshot household membership for recipients + shopper name.
	if h.householdClient == nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "household client unavailable"})
		return
	}
	hhRes, err := h.householdClient.GetHousehold(c.Request.Context(), &pbHousehold.GetHouseholdRequest{
		HouseholdId: householdID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	var shopperName string
	var recipients []int64
	for _, m := range hhRes.Household.Members {
		if m.Id == shopperID {
			shopperName = m.Name
			if shopperName == "" {
				shopperName = m.Email
			}
			continue
		}
		recipients = append(recipients, m.Id)
	}

	// Idempotency lookup: ask any recipient whether they already have a
	// going_shopping notification today with EntityId = shopperID. We pick the
	// first recipient; they all share the same dedup row.
	if h.notificationClient != nil && len(recipients) > 0 {
		existing, lookupErr := h.notificationClient.GetByTypeAndEntity(c.Request.Context(), &pbNotif.GetByTypeAndEntityRequest{
			UserId:   recipients[0],
			Type:     goingShoppingNotificationType,
			EntityId: shopperID,
			Since:    midnight.Format(time.RFC3339),
		})
		if lookupErr == nil && existing != nil && len(existing.Notifications) > 0 {
			c.JSON(http.StatusOK, gin.H{
				"announced": false,
				"reason":    "already announced today",
			})
			return
		}
	}

	title := "Going to the supermarket"
	body := fmt.Sprintf("%s is going shopping — %d %s on the list",
		displayShopperName(shopperName, shopperID), itemCount, pluralizeItems(itemCount))
	for _, recipientID := range recipients {
		h.notifyWithEntity(c.Request.Context(), recipientID, goingShoppingNotificationType, shopperID, title, body)
	}

	c.JSON(http.StatusOK, gin.H{
		"announced":  true,
		"recipients": len(recipients),
		"item_count": itemCount,
	})
}

func displayShopperName(name string, id int64) string {
	if name != "" {
		return name
	}
	return fmt.Sprintf("User #%d", id)
}

func pluralizeItems(n int) string {
	if n == 1 {
		return "item"
	}
	return "items"
}
