package handlers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	pb "github.com/roomly/backend/proto/finance/v1"
)

func (h *GatewayHandler) LogExpense(c *gin.Context) {
	var req pb.LogExpenseRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	req.HouseholdId = householdID

	res, err := h.financeClient.LogExpense(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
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
