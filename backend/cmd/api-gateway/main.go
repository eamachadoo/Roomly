package main

import (
	"log"
	"os"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/roomly/backend/internal/gateway/handlers"
	"github.com/roomly/backend/internal/gateway/middleware"
	pbChore "github.com/roomly/backend/proto/chore/v1"
	pbFinance "github.com/roomly/backend/proto/finance/v1"
	pbHousehold "github.com/roomly/backend/proto/household/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

func getEnvOrDefault(key, fallback string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return fallback
}

func main() {
	householdHost := getEnvOrDefault("HOUSEHOLD_HOST", "localhost:50052")
	householdConn, err := grpc.Dial(householdHost, grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		log.Fatalf("Failed to connect to household service: %v", err)
	}
	defer householdConn.Close()
	householdClient := pbHousehold.NewHouseholdServiceClient(householdConn)

	choreHost := getEnvOrDefault("CHORE_HOST", "localhost:50053")
	choreConn, err := grpc.Dial(choreHost, grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		log.Fatalf("Failed to connect to chore service: %v", err)
	}
	defer choreConn.Close()
	choreClient := pbChore.NewChoreServiceClient(choreConn)

	financeHost := getEnvOrDefault("FINANCE_HOST", "localhost:50054")
	financeConn, err := grpc.Dial(financeHost, grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		log.Fatalf("Failed to connect to finance service: %v", err)
	}
	defer financeConn.Close()
	financeClient := pbFinance.NewFinanceServiceClient(financeConn)

	h := handlers.NewGatewayHandler(householdClient, choreClient, financeClient)

	router := gin.Default()

	// Use official CORS middleware
	config := cors.DefaultConfig()
	config.AllowAllOrigins = true
	config.AllowMethods = []string{"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"}
	config.AllowHeaders = []string{"Origin", "Content-Length", "Content-Type", "Authorization"}
	router.Use(cors.New(config))

	api := router.Group("/api/v1")
	{
		api.POST("/register", h.RegisterAccount)
		api.POST("/login", h.Login)

		protected := api.Group("/")
		protected.Use(middleware.AuthRequired())
		{
			// Household
			protected.PUT("/account", h.CustomizeAccount)
			protected.POST("/households", h.CreateHousehold)
			protected.POST("/households/invite", h.InviteUser)
			protected.PUT("/households/config", h.UpdateHouseholdConfig)

			// Chores
			protected.POST("/chores", h.CreateChore)
			protected.POST("/chores/household", h.GetHouseholdChores)
			protected.POST("/chores/schedule/generate", h.GenerateSchedule)

			// Finances
			protected.POST("/expenses", h.LogExpense)
			protected.POST("/expenses/balances", h.GetHouseholdBalance)
		}
	}

	log.Println("API Gateway listening on :8080")
	if err := router.Run(":8080"); err != nil {
		log.Fatalf("Failed to run gateway: %v", err)
	}
}
