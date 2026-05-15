package middleware

import (
	"net/http"
	"strconv"

	pbHousehold "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
	"github.com/gin-gonic/gin"
)

func HouseholdMemberRequired(householdClient pbHousehold.HouseholdServiceClient) gin.HandlerFunc {
	return func(c *gin.Context) {
		householdIDStr := c.Param("household_id")
		if householdIDStr == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "household_id parameter is required"})
			c.Abort()
			return
		}

		householdID, err := strconv.ParseInt(householdIDStr, 10, 64)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid household_id parameter"})
			c.Abort()
			return
		}

		userID, exists := c.Get("userID")
		if !exists {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
			c.Abort()
			return
		}

		res, err := householdClient.CheckMembership(c.Request.Context(), &pbHousehold.CheckMembershipRequest{
			HouseholdId: householdID,
			UserId:      int64(userID.(uint)),
		})

		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to verify household membership"})
			c.Abort()
			return
		}

		if !res.IsMember {
			c.JSON(http.StatusForbidden, gin.H{"error": "forbidden: user is not a member of this household"})
			c.Abort()
			return
		}

		c.Next()
	}
}
