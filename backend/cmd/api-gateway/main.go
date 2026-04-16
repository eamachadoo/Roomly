package main

import (
	"log"

	"github.com/gin-gonic/gin"
	"github.com/roomly/backend/internal/gateway/handlers"
	"github.com/roomly/backend/internal/gateway/middleware"
	pb "github.com/roomly/backend/proto/household/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

func main() {
	conn, err := grpc.Dial("localhost:50052", grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		log.Fatalf("Failed to connect to household service: %v", err)
	}
	defer conn.Close()

	householdClient := pb.NewHouseholdServiceClient(conn)
	h := handlers.NewGatewayHandler(householdClient)

	router := gin.Default()

	api := router.Group("/api/v1")
	{
		api.POST("/register", h.RegisterAccount)
		api.POST("/login", h.Login)

		protected := api.Group("/")
		protected.Use(middleware.AuthRequired())
		{
			protected.PUT("/account", h.CustomizeAccount)
			protected.POST("/households", h.CreateHousehold)
			protected.POST("/households/invite", h.InviteUser)
			protected.PUT("/households/config", h.UpdateHouseholdConfig)
		}
	}

	log.Println("API Gateway listening on :8080")
	if err := router.Run(":8080"); err != nil {
		log.Fatalf("Failed to run gateway: %v", err)
	}
}
