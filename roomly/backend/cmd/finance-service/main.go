package main

import (
	"log"
	"net"
	"os"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/adapters/db"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/adapters/grpc"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/api"
	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/finance/v1"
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

	dbAdapter, err := db.NewAdapter(gormDB)
	if err != nil {
		log.Fatalf("Failed to initialize db adapter: %v", err)
	}

	application := api.NewApplication(dbAdapter)
	grpcAdapter := grpc.NewAdapter(application)

	listener, err := net.Listen("tcp", ":50054")
	if err != nil {
		log.Fatalf("Failed to listen: %v", err)
	}

	server := grpcServer.NewServer()
	pb.RegisterFinanceServiceServer(server, grpcAdapter)

	log.Println("Finance service listening on :50054")
	if err := server.Serve(listener); err != nil {
		log.Fatalf("Failed to serve: %v", err)
	}
}
