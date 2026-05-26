package handlers

import (
	"context"
	"log"
	"net/http"
	"strconv"

	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/notification/v1"
	"github.com/gin-gonic/gin"
)

// notify sends a notification, logging any errors without failing the request.
func (h *GatewayHandler) notify(ctx context.Context, userID int64, notifType, title, body string) {
	h.notifyWithEntity(ctx, userID, notifType, 0, title, body)
}

// notifyWithEntity is like notify but links the notification to a specific entity (e.g. an assignment ID)
// so callers can later check whether one was already sent for that entity (idempotency).
func (h *GatewayHandler) notifyWithEntity(ctx context.Context, userID int64, notifType string, entityID int64, title, body string) {
	if h.notificationClient == nil {
		return
	}
	_, err := h.notificationClient.CreateNotification(ctx, &pb.CreateNotificationRequest{
		UserId:   userID,
		Type:     notifType,
		Title:    title,
		Body:     body,
		EntityId: entityID,
	})
	if err != nil {
		log.Printf("[NOTIFICATION] failed to create notification for user %d: %v", userID, err)
	}
}

func (h *GatewayHandler) GetNotifications(c *gin.Context) {
	userID, _ := c.Get("userID")
	unreadOnly := c.Query("unread_only") == "true"

	res, err := h.notificationClient.GetUserNotifications(c.Request.Context(), &pb.GetUserNotificationsRequest{
		UserId:     int64(userID.(uint)),
		UnreadOnly: unreadOnly,
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) MarkNotificationRead(c *gin.Context) {
	notifID, _ := strconv.ParseInt(c.Param("notification_id"), 10, 64)
	userID, _ := c.Get("userID")

	res, err := h.notificationClient.MarkAsRead(c.Request.Context(), &pb.MarkAsReadRequest{
		NotificationId: notifID,
		UserId:         int64(userID.(uint)),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) MarkAllNotificationsRead(c *gin.Context) {
	userID, _ := c.Get("userID")

	res, err := h.notificationClient.MarkAllAsRead(c.Request.Context(), &pb.MarkAllAsReadRequest{
		UserId: int64(userID.(uint)),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}

func (h *GatewayHandler) DeleteNotifications(c *gin.Context) {
	userID, _ := c.Get("userID")

	var body struct {
		IDs []int64 `json:"ids"`
	}
	if err := c.ShouldBindJSON(&body); err != nil || len(body.IDs) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ids required"})
		return
	}

	res, err := h.notificationClient.DeleteNotifications(c.Request.Context(), &pb.DeleteNotificationsRequest{
		NotificationIds: body.IDs,
		UserId:          int64(userID.(uint)),
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, res)
}
