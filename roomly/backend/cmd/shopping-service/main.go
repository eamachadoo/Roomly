package main

import (
	"log"
	"net"
	"os"

	dbadapter "github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/shopping/adapters/db"
	grpcadapter "github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/shopping/adapters/grpc"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/shopping/application/core/api"
	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/shopping/v1"
	grpcServer "google.golang.org/grpc"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func main() {
	dbHost := os.Getenv("DB_HOST")
	if dbHost == "" {
		dbHost = "localhost"
	}
	dsn := "host=" + dbHost + " user=roomly password=roomly_password dbname=roomly port=5432 sslmode=disable TimeZone=UTC"

	gormDB, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}

	dbAdapter, err := dbadapter.NewAdapter(gormDB)
	if err != nil {
		log.Fatalf("Failed to initialize db adapter: %v", err)
	}

	application := api.NewApplication(dbAdapter)
	grpcAdapter := grpcadapter.NewAdapter(application)

	listener, err := net.Listen("tcp", ":50056")
	if err != nil {
		log.Fatalf("Failed to listen: %v", err)
	}

	server := grpcServer.NewServer()
	pb.RegisterShoppingServiceServer(server, grpcAdapter)

	log.Println("Shopping service listening on :50056")
	if err := server.Serve(listener); err != nil {
		log.Fatalf("Failed to serve: %v", err)
	}
}
