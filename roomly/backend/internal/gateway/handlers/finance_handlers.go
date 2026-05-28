package handlers

import (
	"fmt"
	"net/http"
	"strconv"

	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/finance/v1"
	pbHousehold "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
	"github.com/gin-gonic/gin"
)

func (h *GatewayHandler) LogExpense(c *gin.Context) {
	var req pb.LogExpenseRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	req.HouseholdId = householdID

	userID, _ := c.Get("userID")

	res, err := h.financeClient.LogExpense(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Notify all household members about the new expense (excluding the payer).
	if h.householdClient != nil {
		householdRes, err := h.householdClient.GetHousehold(c.Request.Context(), &pbHousehold.GetHouseholdRequest{
			HouseholdId: householdID,
		})
		if err == nil {
			payerID := int64(userID.(uint))
			body := fmt.Sprintf("%.2f € logged by user #%d: %s", req.Amount, payerID, req.Description)
			for _, member := range householdRes.Household.Members {
				if member.Id != payerID {
					h.notify(c.Request.Context(), member.Id, "expense_added", "New expense in your household", body)
				}
			}
		}
	}

	c.JSON(http.StatusCreated, res)
}

func (h *GatewayHandler) GetHouseholdBalance(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	req := pb.GetHouseholdBalanceRequest{
		HouseholdId: householdID,
	}

	res, err := h.financeClient.GetHouseholdBalance(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

// GetPairwiseBalances returns the viewer's net balance with each other
// housemate (positive = they owe me, negative = I owe them).
func (h *GatewayHandler) GetPairwiseBalances(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	res, err := h.financeClient.GetPairwiseBalances(c.Request.Context(), &pb.GetPairwiseBalancesRequest{
		HouseholdId: householdID,
		UserId:      int64(userID.(uint)),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

// GetPairwiseBreakdown returns the drill-down between the viewer and a
// specific other user identified in the URL.
func (h *GatewayHandler) GetPairwiseBreakdown(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	otherID, err := strconv.ParseInt(c.Param("other_user_id"), 10, 64)
	if err != nil || otherID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid other_user_id"})
		return
	}
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	res, err := h.financeClient.GetPairwiseBreakdown(c.Request.Context(), &pb.GetPairwiseBreakdownRequest{
		HouseholdId: householdID,
		UserA:       int64(userID.(uint)),
		UserB:       otherID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) SettleDebt(c *gin.Context) {
	var req pb.SettleDebtRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	req.HouseholdId = householdID

	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	req.FromUserId = int64(userID.(uint))

	res, err := h.financeClient.SettleDebt(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	// Notify the recipient that a debt was settled in their favour.
	if req.ToUserId > 0 && req.ToUserId != req.FromUserId {
		body := fmt.Sprintf("%.2f € was settled by user #%d", req.Amount, req.FromUserId)
		h.notify(c.Request.Context(), req.ToUserId, "debt_settled", "A debt was settled with you", body)
	}

	c.JSON(http.StatusOK, res)
}
