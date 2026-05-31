package handlers

import (
	"net/http"
	"strconv"

	pbChore "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/chore/v1"
	pbFinance "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/finance/v1"
	pbHousehold "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
	pbNotification "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/notification/v1"
	pbShopping "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/shopping/v1"
	"github.com/gin-gonic/gin"
)

type GatewayHandler struct {
	householdClient    pbHousehold.HouseholdServiceClient
	choreClient        pbChore.ChoreServiceClient
	financeClient      pbFinance.FinanceServiceClient
	notificationClient pbNotification.NotificationServiceClient
	shoppingClient     pbShopping.ShoppingServiceClient
}

func NewGatewayHandler(
	householdClient pbHousehold.HouseholdServiceClient,
	choreClient pbChore.ChoreServiceClient,
	financeClient pbFinance.FinanceServiceClient,
	notificationClient pbNotification.NotificationServiceClient,
	shoppingClient pbShopping.ShoppingServiceClient,
) *GatewayHandler {
	return &GatewayHandler{
		householdClient:    householdClient,
		choreClient:        choreClient,
		financeClient:      financeClient,
		notificationClient: notificationClient,
		shoppingClient:     shoppingClient,
	}
}

func (h *GatewayHandler) RegisterAccount(c *gin.Context) {
	var req pbHousehold.CreateAccountRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	res, err := h.householdClient.CreateAccount(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, res)
}

func (h *GatewayHandler) Login(c *gin.Context) {
	var req pbHousehold.LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	res, err := h.householdClient.Login(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) CustomizeAccount(c *gin.Context) {
	var req pbHousehold.CustomizeAccountRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID, _ := c.Get("userID")
	req.UserId = int64(userID.(uint))

	res, err := h.householdClient.CustomizeAccount(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) CreateHousehold(c *gin.Context) {
	var req pbHousehold.CreateHouseholdRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	userID, _ := c.Get("userID")
	req.OwnerUserId = int64(userID.(uint))

	res, err := h.householdClient.CreateHousehold(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, res)
}

func (h *GatewayHandler) InviteUser(c *gin.Context) {
	var req pbHousehold.InviteUserRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	req.HouseholdId = householdID

	userID, _ := c.Get("userID")
	req.InviterUserId = int64(userID.(uint))

	res, err := h.householdClient.InviteUser(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	h.notify(c.Request.Context(), res.InvitedUserId,
		"household_invite",
		"You've been added to a household",
		"You were added to household #"+strconv.FormatInt(req.HouseholdId, 10),
	)

	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) UpdateHouseholdConfig(c *gin.Context) {
	var req pbHousehold.UpdateHouseholdConfigRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	req.HouseholdId = householdID

	res, err := h.householdClient.UpdateHouseholdConfig(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) GetMe(c *gin.Context) {
	userID, _ := c.Get("userID")
	res, err := h.householdClient.GetUser(c.Request.Context(), &pbHousehold.GetUserRequest{
		UserId: int64(userID.(uint)),
	})
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user no longer exists"})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"user_id": res.User.Id,
		"email":   res.User.Email,
		"name":    res.User.Name,
	})
}

func (h *GatewayHandler) GetHousehold(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	req := pbHousehold.GetHouseholdRequest{
		HouseholdId: householdID,
	}

	res, err := h.householdClient.GetHousehold(c.Request.Context(), &req)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) GetUserHouseholds(c *gin.Context) {
	userID, _ := c.Get("userID")
	res, err := h.householdClient.GetUserHouseholds(c.Request.Context(), &pbHousehold.GetUserHouseholdsRequest{
		UserId: int64(userID.(uint)),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) GenerateInviteCode(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)

	res, err := h.householdClient.GenerateInviteCode(c.Request.Context(), &pbHousehold.GenerateInviteCodeRequest{
		HouseholdId: householdID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"code": res.Code, "expires_at": res.ExpiresAt})
}

func (h *GatewayHandler) DeleteAccount(c *gin.Context) {
	userID, _ := c.Get("userID")
	_, err := h.householdClient.DeleteAccount(c.Request.Context(), &pbHousehold.DeleteAccountRequest{
		UserId: int64(userID.(uint)),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Account deleted successfully"})
}

func (h *GatewayHandler) JoinHouseholdByCode(c *gin.Context) {
	var body struct {
		Code string `json:"code"`
	}
	if err := c.ShouldBindJSON(&body); err != nil || body.Code == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "code is required"})
		return
	}

	userID, _ := c.Get("userID")

	res, err := h.householdClient.JoinHouseholdByCode(c.Request.Context(), &pbHousehold.JoinHouseholdByCodeRequest{
		Code:   body.Code,
		UserId: int64(userID.(uint)),
	})
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// A new member joining triggers a schedule regeneration mid-week.
	// Notify the existing members; the joiner already sees their fresh schedule.
	if res != nil && res.Household != nil {
		h.fanOutScheduleChanged(c.Request.Context(), res.Household.Id, int64(userID.(uint)), "a new housemate joined")
	}

	c.JSON(http.StatusOK, res)
}
