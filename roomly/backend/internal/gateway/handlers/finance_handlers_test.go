package handlers_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/gateway/handlers"
	pbFinance "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/finance/v1"
	"github.com/gin-gonic/gin"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type mockFinanceClient struct {
	pbFinance.FinanceServiceClient
	logExpenseRes *pbFinance.LogExpenseResponse
	logExpenseErr error
	getBalanceRes *pbFinance.GetHouseholdBalanceResponse
	getBalanceErr error
	getDebtsRes   *pbFinance.GetUserDebtsResponse
	getDebtsErr   error
	settleDebtRes *pbFinance.SettleDebtResponse
	settleDebtErr error
}

func (m *mockFinanceClient) LogExpense(ctx context.Context, in *pbFinance.LogExpenseRequest, opts ...grpc.CallOption) (*pbFinance.LogExpenseResponse, error) {
	return m.logExpenseRes, m.logExpenseErr
}
func (m *mockFinanceClient) GetHouseholdBalance(ctx context.Context, in *pbFinance.GetHouseholdBalanceRequest, opts ...grpc.CallOption) (*pbFinance.GetHouseholdBalanceResponse, error) {
	return m.getBalanceRes, m.getBalanceErr
}
func (m *mockFinanceClient) GetUserDebts(ctx context.Context, in *pbFinance.GetUserDebtsRequest, opts ...grpc.CallOption) (*pbFinance.GetUserDebtsResponse, error) {
	return m.getDebtsRes, m.getDebtsErr
}
func (m *mockFinanceClient) SettleDebt(ctx context.Context, in *pbFinance.SettleDebtRequest, opts ...grpc.CallOption) (*pbFinance.SettleDebtResponse, error) {
	return m.settleDebtRes, m.settleDebtErr
}

func setupFinanceRouter(h *handlers.GatewayHandler) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()

	mockAuth := func(c *gin.Context) {
		c.Set("userID", uint(1))
		c.Next()
	}

	protected := r.Group("/")
	protected.Use(mockAuth)
	{
		protected.POST("/households/:household_id/expenses", h.LogExpense)
		protected.GET("/households/:household_id/balance", h.GetHouseholdBalance)
		protected.GET("/households/:household_id/debts", h.GetUserDebts)
		protected.POST("/households/:household_id/settle", h.SettleDebt)
	}

	return r
}

func TestLogExpense(t *testing.T) {
	mockClient := &mockFinanceClient{
		logExpenseRes: &pbFinance.LogExpenseResponse{
			Expense: &pbFinance.Expense{Id: 1, Amount: 50.0},
		},
	}
	handler := handlers.NewGatewayHandler(nil, nil, mockClient, nil, nil)
	r := setupFinanceRouter(handler)

	tests := []struct {
		name           string
		body           interface{}
		mockErr        error
		expectedStatus int
	}{
		{
			name: "Valid Request",
			body: map[string]interface{}{
				"paid_by_user_id":      1,
				"amount":               50.0,
				"description":          "Groceries",
				"split_among_user_ids": []int64{1, 2},
			},
			expectedStatus: http.StatusCreated,
		},
		{
			name:           "Invalid JSON",
			body:           "{invalid json",
			expectedStatus: http.StatusBadRequest,
		},
		{
			name: "gRPC Error - Negative Amount",
			body: map[string]interface{}{
				"paid_by_user_id":      1,
				"amount":               -50.0,
				"split_among_user_ids": []int64{1, 2},
			},
			mockErr:        status.Error(codes.InvalidArgument, "amount must be positive"),
			expectedStatus: http.StatusInternalServerError,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			mockClient.logExpenseErr = tc.mockErr

			var bodyBytes []byte
			if str, ok := tc.body.(string); ok {
				bodyBytes = []byte(str)
			} else {
				bodyBytes, _ = json.Marshal(tc.body)
			}

			req, _ := http.NewRequest(http.MethodPost, "/households/1/expenses", bytes.NewBuffer(bodyBytes))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()

			r.ServeHTTP(w, req)

			if w.Code != tc.expectedStatus {
				t.Errorf("expected status %d, got %d", tc.expectedStatus, w.Code)
			}
		})
	}
}

func TestSettleDebt(t *testing.T) {
	mockClient := &mockFinanceClient{
		settleDebtRes: &pbFinance.SettleDebtResponse{
			Success: true,
		},
	}
	handler := handlers.NewGatewayHandler(nil, nil, mockClient, nil, nil)
	r := setupFinanceRouter(handler)

	tests := []struct {
		name           string
		body           interface{}
		mockErr        error
		expectedStatus int
	}{
		{
			name: "Valid Request",
			body: map[string]interface{}{
				"to_user_id": 2,
				"amount":     25.0,
			},
			expectedStatus: http.StatusOK,
		},
		{
			name: "gRPC Error",
			body: map[string]interface{}{
				"to_user_id": 2,
				"amount":     -25.0,
			},
			mockErr:        status.Error(codes.InvalidArgument, "amount must be positive"),
			expectedStatus: http.StatusInternalServerError,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			mockClient.settleDebtErr = tc.mockErr

			bodyBytes, _ := json.Marshal(tc.body)
			req, _ := http.NewRequest(http.MethodPost, "/households/1/settle", bytes.NewBuffer(bodyBytes))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()

			r.ServeHTTP(w, req)

			if w.Code != tc.expectedStatus {
				t.Errorf("expected status %d, got %d", tc.expectedStatus, w.Code)
			}
		})
	}
}

func TestGetHouseholdBalance(t *testing.T) {
	mockClient := &mockFinanceClient{
		getBalanceRes: &pbFinance.GetHouseholdBalanceResponse{
			Balances: []*pbFinance.Balance{
				{UserId: 101, Amount: 50.0},
				{UserId: 102, Amount: -50.0},
			},
		},
	}
	handler := handlers.NewGatewayHandler(nil, nil, mockClient, nil, nil)
	r := setupFinanceRouter(handler)

	req, _ := http.NewRequest(http.MethodGet, "/households/1/balance", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Errorf("expected 200, got %d", w.Code)
	}

	// Error
	mockClient.getBalanceErr = status.Error(codes.Internal, "db error")
	w2 := httptest.NewRecorder()
	r.ServeHTTP(w2, req)
	if w2.Code != http.StatusInternalServerError {
		t.Errorf("expected 500, got %d", w2.Code)
	}
}

func TestGetUserDebts(t *testing.T) {
	mockClient := &mockFinanceClient{
		getDebtsRes: &pbFinance.GetUserDebtsResponse{
			Debts: []*pbFinance.Debt{
				{FromUserId: 1, ToUserId: 2, Amount: 25.0},
			},
		},
	}
	handler := handlers.NewGatewayHandler(nil, nil, mockClient, nil, nil)
	r := setupFinanceRouter(handler)

	req, _ := http.NewRequest(http.MethodGet, "/households/1/debts", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Errorf("expected 200, got %d", w.Code)
	}

	// Error
	mockClient.getDebtsErr = status.Error(codes.Internal, "error")
	w2 := httptest.NewRecorder()
	r.ServeHTTP(w2, req)
	if w2.Code != http.StatusInternalServerError {
		t.Errorf("expected 500, got %d", w2.Code)
	}
}
