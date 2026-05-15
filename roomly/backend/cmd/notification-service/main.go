package main

import (
	"log"
	"net"
	"os"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/notification"
	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/notification/v1"
	"google.golang.org/grpc"
)

func main() {
	dbHost := os.Getenv("DB_HOST")
	if dbHost == "" {
		dbHost = "localhost"
	}
	dsn := "host=" + dbHost + " user=roomly password=roomly_password dbname=roomly port=5432 sslmode=disable TimeZone=UTC"
	repo := notification.NewRepository(dsn)
	server := notification.NewServer(repo)

	listener, err := net.Listen("tcp", ":50055")
	if err != nil {
		log.Fatalf("Failed to listen: %v", err)
	}

	grpcServer := grpc.NewServer()
	pb.RegisterNotificationServiceServer(grpcServer, server)

	log.Println("Notification service listening on :50055")
	if err := grpcServer.Serve(listener); err != nil {
		log.Fatalf("Failed to serve: %v", err)
	}
}
