package main

import (
	"log"
	"net"
	"os"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/household"
	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
	"google.golang.org/grpc"
)

func main() {
	dbHost := os.Getenv("DB_HOST")
	if dbHost == "" {
		dbHost = "localhost"
	}
	dsn := "host=" + dbHost + " user=roomly password=roomly_password dbname=roomly port=5432 sslmode=disable TimeZone=UTC"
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
