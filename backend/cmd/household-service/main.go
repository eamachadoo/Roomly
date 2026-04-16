package main

import (
	"log"
	"net"

	"github.com/roomly/backend/internal/household"
	pb "github.com/roomly/backend/proto/household/v1"
	"google.golang.org/grpc"
)

func main() {
	dsn := "host=localhost user=roomly password=roomly_password dbname=roomly port=5432 sslmode=disable TimeZone=UTC"
	repo := household.NewRepository(dsn)
	server := household.NewServer(repo)

	listener, err := net.Listen("tcp", ":50052")
	if err != nil {
		log.Fatalf("Failed to listen: %v", err)
	}

	grpcServer := grpc.NewServer()
	pb.RegisterHouseholdServiceServer(grpcServer, server)

	log.Println("Household service listening on :50052")
	if err := grpcServer.Serve(listener); err != nil {
		log.Fatalf("Failed to serve: %v", err)
	}
}
