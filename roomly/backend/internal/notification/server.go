package notification

import (
	"context"
	"fmt"

	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/notification/v1"
)

type Server struct {
	pb.UnimplementedNotificationServiceServer
	repo *Repository
}

func NewServer(repo *Repository) *Server {
	return &Server{repo: repo}
}

func convert(n *Notification) *pb.Notification {
	return &pb.Notification{
		Id:        int64(n.ID),
		UserId:    int64(n.UserID),
		Type:      n.Type,
		Title:     n.Title,
		Body:      n.Body,
		Read:      n.Read,
		CreatedAt: n.CreatedAt.Format("2006-01-02T15:04:05Z"),
	}
}

func (s *Server) CreateNotification(ctx context.Context, req *pb.CreateNotificationRequest) (*pb.CreateNotificationResponse, error) {
	n, err := s.repo.Create(uint(req.UserId), req.Type, req.Title, req.Body)
	if err != nil {
		return nil, fmt.Errorf("failed to create notification: %w", err)
	}
	return &pb.CreateNotificationResponse{Notification: convert(n)}, nil
}

func (s *Server) GetUserNotifications(ctx context.Context, req *pb.GetUserNotificationsRequest) (*pb.GetUserNotificationsResponse, error) {
	notifications, err := s.repo.GetByUser(uint(req.UserId), req.UnreadOnly)
	if err != nil {
		return nil, fmt.Errorf("failed to get notifications: %w", err)
	}

	var pbNotifs []*pb.Notification
	for i := range notifications {
		pbNotifs = append(pbNotifs, convert(&notifications[i]))
	}
	return &pb.GetUserNotificationsResponse{Notifications: pbNotifs}, nil
}

func (s *Server) MarkAsRead(ctx context.Context, req *pb.MarkAsReadRequest) (*pb.MarkAsReadResponse, error) {
	if err := s.repo.MarkAsRead(uint(req.NotificationId), uint(req.UserId)); err != nil {
		return nil, fmt.Errorf("failed to mark as read: %w", err)
	}
	return &pb.MarkAsReadResponse{Success: true}, nil
}

func (s *Server) MarkAllAsRead(ctx context.Context, req *pb.MarkAllAsReadRequest) (*pb.MarkAllAsReadResponse, error) {
	if err := s.repo.MarkAllAsRead(uint(req.UserId)); err != nil {
		return nil, fmt.Errorf("failed to mark all as read: %w", err)
	}
	return &pb.MarkAllAsReadResponse{Success: true}, nil
}

func (s *Server) DeleteNotifications(ctx context.Context, req *pb.DeleteNotificationsRequest) (*pb.DeleteNotificationsResponse, error) {
	ids := make([]uint, len(req.NotificationIds))
	for i, id := range req.NotificationIds {
		ids[i] = uint(id)
	}
	if err := s.repo.Delete(ids, uint(req.UserId)); err != nil {
		return nil, fmt.Errorf("failed to delete notifications: %w", err)
	}
	return &pb.DeleteNotificationsResponse{Success: true}, nil
}
