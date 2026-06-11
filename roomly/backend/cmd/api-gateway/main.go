package main

import (
	"log"
	"os"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/gateway/handlers"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/gateway/middleware"
	pbChore "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/chore/v1"
	pbFinance "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/finance/v1"
	pbHousehold "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
	pbNotification "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/notification/v1"
	pbShopping "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/shopping/v1"
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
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

	notificationHost := getEnvOrDefault("NOTIFICATION_HOST", "localhost:50055")
	notificationConn, err := grpc.Dial(notificationHost, grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		log.Fatalf("Failed to connect to notification service: %v", err)
	}
	defer notificationConn.Close()
	notificationClient := pbNotification.NewNotificationServiceClient(notificationConn)

	shoppingHost := getEnvOrDefault("SHOPPING_HOST", "localhost:50056")
	shoppingConn, err := grpc.Dial(shoppingHost, grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		log.Fatalf("Failed to connect to shopping service: %v", err)
	}
	defer shoppingConn.Close()
	shoppingClient := pbShopping.NewShoppingServiceClient(shoppingConn)

	h := handlers.NewGatewayHandler(householdClient, choreClient, financeClient, notificationClient, shoppingClient)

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
			// Household Creation & Generic Actions
			protected.GET("/me", h.GetMe)
			protected.PUT("/account", h.CustomizeAccount)
			protected.DELETE("/account", h.DeleteAccount)
			protected.GET("/me/schedule", h.GetMySchedule)
			protected.PUT("/me/schedule", h.SetMySchedule)
			protected.GET("/households", h.GetUserHouseholds)
			protected.POST("/households", h.CreateHousehold)
			protected.POST("/households/join", h.JoinHouseholdByCode)

			// Notifications
			protected.GET("/notifications", h.GetNotifications)
			protected.PUT("/notifications/read-all", h.MarkAllNotificationsRead)
			protected.PUT("/notifications/:notification_id/read", h.MarkNotificationRead)
			protected.DELETE("/notifications", h.DeleteNotifications)

			// Household-Scoped Actions
			householdScope := protected.Group("/households/:household_id")
			householdScope.Use(middleware.HouseholdMemberRequired(householdClient))
			{
				householdScope.GET("", h.GetHousehold)
				householdScope.POST("/invite", h.InviteUser)
				householdScope.POST("/invite-code", h.GenerateInviteCode)
				householdScope.PUT("/config", h.UpdateHouseholdConfig)
				householdScope.POST("/leave", h.LeaveHousehold)
				householdScope.DELETE("/members/:user_id", h.RemoveMember)

				// Chores
				householdScope.POST("/chores", h.CreateChore)
				householdScope.GET("/chores", h.GetHouseholdChores)
				householdScope.GET("/chores/schedule", h.GetSchedule)
				householdScope.POST("/chores/schedule/generate", h.GenerateSchedule)
				householdScope.POST("/chores/check-overdue", h.CheckOverdueChores)
				householdScope.POST("/chores/availability", h.SetUserAvailability)
				householdScope.POST("/chores/assignments/:assignment_id/complete", h.CompleteChore)
				householdScope.POST("/chores/assignments/:assignment_id/uncomplete", h.UncompleteChore)
				householdScope.PUT("/chores/:chore_id", h.UpdateChore)
				householdScope.DELETE("/chores/:chore_id", h.DeleteChore)
				householdScope.POST("/chores/:chore_id/feedback", h.SubmitChoreFeedback)
				householdScope.GET("/fairness", h.GetFairnessScores)

				// Finances
				householdScope.POST("/expenses", h.LogExpense)
				householdScope.GET("/expenses", h.GetExpenses)
				householdScope.GET("/expenses/balances", h.GetHouseholdBalance)
				householdScope.GET("/expenses/balances/pair-wise", h.GetPairwiseBalances)
				householdScope.GET("/expenses/balances/with/:other_user_id", h.GetPairwiseBreakdown)
				householdScope.POST("/expenses/settle", h.SettleDebt)
				householdScope.POST("/expenses/:expense_id/pay", h.SettleExpense)
				householdScope.DELETE("/expenses/:expense_id", h.DeleteExpense)
				householdScope.POST("/expenses/check-aging", h.CheckAgingDebts)
				householdScope.POST("/expenses/remind/:debtor_id", h.RemindDebt)
				householdScope.GET("/rent", h.GetRentStatus)
				householdScope.PUT("/rent", h.SetRentConfig)
				householdScope.POST("/rent/pay", h.MarkRentPaid)

				// Shopping
				householdScope.GET("/shopping", h.GetShoppingItems)
				householdScope.POST("/shopping", h.AddShoppingItem)
				householdScope.POST("/shopping/going", h.AnnounceGoingShopping)
				householdScope.POST("/shopping/:item_id/complete", h.CompleteShoppingItem)
				householdScope.POST("/shopping/:item_id/uncomplete", h.UncompleteShoppingItem)
				householdScope.DELETE("/shopping/:item_id", h.DeleteShoppingItem)
			}
		}
	}

	log.Println("API Gateway listening on :8080")
	if err := router.Run(":8080"); err != nil {
		log.Fatalf("Failed to run gateway: %v", err)
	}
}
