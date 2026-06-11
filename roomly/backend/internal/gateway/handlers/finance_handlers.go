package handlers

import (
	"fmt"
	"net/http"
	"strconv"
	"time"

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

	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	req.PaidByUserId = int64(userID.(uint))
	if req.Date == "" {
		req.Date = time.Now().Format("2006-01-02")
	}
	if len(req.SplitAmongUserIds) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "select at least one household member"})
		return
	}
	if h.householdClient != nil {
		householdRes, err := h.householdClient.GetHousehold(c.Request.Context(), &pbHousehold.GetHouseholdRequest{
			HouseholdId: householdID,
		})
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to validate expense members"})
			return
		}
		memberIDs := make(map[int64]struct{}, len(householdRes.Household.Members))
		for _, member := range householdRes.Household.Members {
			memberIDs[member.Id] = struct{}{}
		}
		seen := make(map[int64]struct{}, len(req.SplitAmongUserIds))
		for _, splitUserID := range req.SplitAmongUserIds {
			if _, isMember := memberIDs[splitUserID]; !isMember {
				c.JSON(http.StatusBadRequest, gin.H{"error": "expense can only be split with household members"})
				return
			}
			if _, duplicate := seen[splitUserID]; duplicate {
				c.JSON(http.StatusBadRequest, gin.H{"error": "expense members must be unique"})
				return
			}
			seen[splitUserID] = struct{}{}
		}
	}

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

func (h *GatewayHandler) GetExpenses(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	res, err := h.financeClient.GetExpenses(c.Request.Context(), &pb.GetExpensesRequest{
		HouseholdId: householdID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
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

// RemindDebt sends a debt_reminder notification to a user who owes the caller money.
// It verifies the debt is real before firing the notification.
func (h *GatewayHandler) RemindDebt(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	debtorID, err := strconv.ParseInt(c.Param("debtor_id"), 10, 64)
	if err != nil || debtorID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid debtor_id"})
		return
	}
	callerRaw, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	callerID := int64(callerRaw.(uint))
	if callerID == debtorID {
		c.JSON(http.StatusBadRequest, gin.H{"error": "cannot remind yourself"})
		return
	}

	// Confirm the debt actually exists from the caller's perspective.
	balRes, err := h.financeClient.GetPairwiseBalances(c.Request.Context(), &pb.GetPairwiseBalancesRequest{
		HouseholdId: householdID,
		UserId:      callerID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not fetch balances"})
		return
	}
	var amount float64
	for _, b := range balRes.Balances {
		if b.OtherUserId == debtorID && b.Amount > 0.001 {
			amount = b.Amount
			break
		}
	}
	if amount == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "no outstanding debt from this user"})
		return
	}

	// Resolve the caller's name for the notification body.
	callerName := fmt.Sprintf("user #%d", callerID)
	if h.householdClient != nil {
		if hRes, err := h.householdClient.GetHousehold(c.Request.Context(), &pbHousehold.GetHouseholdRequest{
			HouseholdId: householdID,
		}); err == nil {
			for _, m := range hRes.Household.Members {
				if m.Id == callerID {
					if m.Name != "" {
						callerName = m.Name
					} else {
						callerName = m.Email
					}
					break
				}
			}
		}
	}

	body := fmt.Sprintf("%s is reminding you that you owe €%.2f", callerName, amount)
	h.notify(c.Request.Context(), debtorID, "debt_reminder", "Payment reminder", body)

	c.JSON(http.StatusOK, gin.H{"sent": true})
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
		payerName := fmt.Sprintf("user #%d", req.FromUserId)
		if h.householdClient != nil {
			if hRes, err := h.householdClient.GetHousehold(c.Request.Context(), &pbHousehold.GetHouseholdRequest{
				HouseholdId: householdID,
			}); err == nil {
				for _, m := range hRes.Household.Members {
					if m.Id == req.FromUserId {
						if m.Name != "" {
							payerName = m.Name
						} else {
							payerName = m.Email
						}
						break
					}
				}
			}
		}
		body := fmt.Sprintf("%s says they paid you €%.2f. Did you receive it?", payerName, req.Amount)
		h.notify(c.Request.Context(), req.ToUserId, "debt_settled", "Confirm payment received", body)
	}

	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) SettleExpense(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	expenseID, err := strconv.ParseInt(c.Param("expense_id"), 10, 64)
	if err != nil || expenseID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid expense_id"})
		return
	}
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	res, err := h.financeClient.SettleExpense(c.Request.Context(), &pb.SettleExpenseRequest{
		HouseholdId: householdID,
		ExpenseId:   expenseID,
		UserId:      int64(userID.(uint)),
	})
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) DeleteExpense(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	expenseID, err := strconv.ParseInt(c.Param("expense_id"), 10, 64)
	if err != nil || expenseID <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid expense_id"})
		return
	}
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}

	res, err := h.financeClient.DeleteExpense(c.Request.Context(), &pb.DeleteExpenseRequest{
		HouseholdId:     householdID,
		ExpenseId:       expenseID,
		RequesterUserId: int64(userID.(uint)),
	})
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) GetRentStatus(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	res, err := h.financeClient.GetRentStatus(c.Request.Context(), &pb.GetRentStatusRequest{
		HouseholdId: householdID,
		UserId:      int64(userID.(uint)),
		Period:      time.Now().Format("2006-01"),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) SetRentConfig(c *gin.Context) {
	var body struct {
		Amount float64 `json:"amount"`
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
	if h.householdClient == nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "household service unavailable"})
		return
	}
	householdRes, err := h.householdClient.GetHousehold(c.Request.Context(), &pbHousehold.GetHouseholdRequest{
		HouseholdId: householdID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to verify household owner"})
		return
	}
	if householdRes.Household.OwnerUserId != int64(userID.(uint)) {
		c.JSON(http.StatusForbidden, gin.H{"error": "only the household owner can set rent"})
		return
	}

	res, err := h.financeClient.SetRentConfig(c.Request.Context(), &pb.SetRentConfigRequest{
		HouseholdId: householdID,
		Amount:      body.Amount,
		DueDay:      1,
		Period:      time.Now().Format("2006-01"),
	})
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) MarkRentPaid(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	userID, exists := c.Get("userID")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	res, err := h.financeClient.MarkRentPaid(c.Request.Context(), &pb.MarkRentPaidRequest{
		HouseholdId: householdID,
		UserId:      int64(userID.(uint)),
		Period:      time.Now().Format("2006-01"),
	})
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}
