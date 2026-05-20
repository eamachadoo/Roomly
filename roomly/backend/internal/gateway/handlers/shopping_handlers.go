package handlers

import (
	"net/http"
	"strconv"

	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/shopping/v1"
	"github.com/gin-gonic/gin"
)

func (h *GatewayHandler) GetShoppingItems(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	res, err := h.shoppingClient.GetShoppingItems(c.Request.Context(), &pb.GetShoppingItemsRequest{
		HouseholdId: householdID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) AddShoppingItem(c *gin.Context) {
	var body struct {
		Name       string `json:"name"`
		Quantity   string `json:"quantity"`
		IsPersonal bool   `json:"is_personal"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	userID, _ := c.Get("userID")

	res, err := h.shoppingClient.AddShoppingItem(c.Request.Context(), &pb.AddShoppingItemRequest{
		HouseholdId:   householdID,
		Name:          body.Name,
		Quantity:      body.Quantity,
		AddedByUserId: int64(userID.(uint)),
		IsPersonal:    body.IsPersonal,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusCreated, res)
}

func (h *GatewayHandler) CompleteShoppingItem(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	itemID, _ := strconv.ParseInt(c.Param("item_id"), 10, 64)
	_, err := h.shoppingClient.CompleteShoppingItem(c.Request.Context(), &pb.CompleteShoppingItemRequest{
		ItemId:      itemID,
		HouseholdId: householdID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *GatewayHandler) UncompleteShoppingItem(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	itemID, _ := strconv.ParseInt(c.Param("item_id"), 10, 64)
	_, err := h.shoppingClient.UncompleteShoppingItem(c.Request.Context(), &pb.UncompleteShoppingItemRequest{
		ItemId:      itemID,
		HouseholdId: householdID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *GatewayHandler) DeleteShoppingItem(c *gin.Context) {
	householdID, _ := strconv.ParseInt(c.Param("household_id"), 10, 64)
	itemID, _ := strconv.ParseInt(c.Param("item_id"), 10, 64)
	_, err := h.shoppingClient.DeleteShoppingItem(c.Request.Context(), &pb.DeleteShoppingItemRequest{
		ItemId:      itemID,
		HouseholdId: householdID,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"success": true})
}
