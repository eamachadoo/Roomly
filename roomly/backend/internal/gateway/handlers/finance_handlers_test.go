package handlers_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/gateway/handlers"
	pbFinance "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/finance/v1"
	pbNotification "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/notification/v1"
	"github.com/gin-gonic/gin"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

// mockNotificationClient captures CreateNotification calls so tests can assert
// what notifications were dispatched.
type mockNotificationClient struct {
	pbNotification.NotificationServiceClient
	createdCalls []*pbNotification.CreateNotificationRequest
	createErr    error
}

func (m *mockNotificationClient) CreateNotification(ctx context.Context, in *pbNotification.CreateNotificationRequest, opts ...grpc.CallOption) (*pbNotification.CreateNotificationResponse, error) {
	m.createdCalls = append(m.createdCalls, in)
	if m.createErr != nil {
		return nil, m.createErr
	}
	return &pbNotification.CreateNotificationResponse{}, nil
}

type mockFinanceClient struct {
	pbFinance.FinanceServiceClient
	logExpenseRes      *pbFinance.LogExpenseResponse
	logExpenseErr      error
	lastLogExpenseReq  *pbFinance.LogExpenseRequest
	getBalanceRes      *pbFinance.GetHouseholdBalanceResponse
	getBalanceErr      error
	getPairBalancesRes *pbFinance.GetPairwiseBalancesResponse
	getPairBalancesErr error
	getBreakdownRes    *pbFinance.GetPairwiseBreakdownResponse
	getBreakdownErr    error
	settleDebtRes      *pbFinance.SettleDebtResponse
	settleDebtErr      error
	getAgingDebtsRes   *pbFinance.GetAgingDebtsResponse
	getAgingDebtsErr   error
}

func (m *mockFinanceClient) LogExpense(ctx context.Context, in *pbFinance.LogExpenseRequest, opts ...grpc.CallOption) (*pbFinance.LogExpenseResponse, error) {
	m.lastLogExpenseReq = in
	return m.logExpenseRes, m.logExpenseErr
}
func (m *mockFinanceClient) GetHouseholdBalance(ctx context.Context, in *pbFinance.GetHouseholdBalanceRequest, opts ...grpc.CallOption) (*pbFinance.GetHouseholdBalanceResponse, error) {
	return m.getBalanceRes, m.getBalanceErr
}
func (m *mockFinanceClient) GetPairwiseBalances(ctx context.Context, in *pbFinance.GetPairwiseBalancesRequest, opts ...grpc.CallOption) (*pbFinance.GetPairwiseBalancesResponse, error) {
	return m.getPairBalancesRes, m.getPairBalancesErr
}
func (m *mockFinanceClient) GetPairwiseBreakdown(ctx context.Context, in *pbFinance.GetPairwiseBreakdownRequest, opts ...grpc.CallOption) (*pbFinance.GetPairwiseBreakdownResponse, error) {
	return m.getBreakdownRes, m.getBreakdownErr
}
func (m *mockFinanceClient) SettleDebt(ctx context.Context, in *pbFinance.SettleDebtRequest, opts ...grpc.CallOption) (*pbFinance.SettleDebtResponse, error) {
	return m.settleDebtRes, m.settleDebtErr
}
func (m *mockFinanceClient) GetAgingDebts(ctx context.Context, in *pbFinance.GetAgingDebtsRequest, opts ...grpc.CallOption) (*pbFinance.GetAgingDebtsResponse, error) {
	return m.getAgingDebtsRes, m.getAgingDebtsErr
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
		protected.GET("/households/:household_id/balance/pair-wise", h.GetPairwiseBalances)
		protected.GET("/households/:household_id/balance/with/:other_user_id", h.GetPairwiseBreakdown)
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

func TestLogExpenseUsesAuthenticatedUserAsPayer(t *testing.T) {
	mockClient := &mockFinanceClient{
		logExpenseRes: &pbFinance.LogExpenseResponse{
			Expense: &pbFinance.Expense{Id: 1, Amount: 50},
		},
	}
	handler := handlers.NewGatewayHandler(nil, nil, mockClient, nil, nil)
	router := setupFinanceRouter(handler)
	body := []byte(`{
		"paid_by_user_id": 999,
		"amount": 50,
		"description": "Internet",
		"split_among_user_ids": [1, 2]
	}`)

	request, _ := http.NewRequest(http.MethodPost, "/households/1/expenses", bytes.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)

	if response.Code != http.StatusCreated {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusCreated)
	}
	if mockClient.lastLogExpenseReq == nil || mockClient.lastLogExpenseReq.PaidByUserId != 1 {
		t.Fatalf("payer ID was not replaced with authenticated user: %+v", mockClient.lastLogExpenseReq)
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

// setupFinanceRouterWithNotifications wires both a finance and a notification
// client into the handler so debt_settled assertions can run.
func setupFinanceRouterWithNotifications(financeClient pbFinance.FinanceServiceClient, notifClient pbNotification.NotificationServiceClient) *gin.Engine {
	h := handlers.NewGatewayHandler(nil, nil, financeClient, notifClient, nil)
	gin.SetMode(gin.TestMode)
	r := gin.New()
	mockAuth := func(c *gin.Context) {
		c.Set("userID", uint(1))
		c.Next()
	}
	protected := r.Group("/")
	protected.Use(mockAuth)
	protected.POST("/households/:household_id/settle", h.SettleDebt)
	return r
}

func TestSettleDebt_FiresDebtSettledNotification(t *testing.T) {
	finance := &mockFinanceClient{
		settleDebtRes: &pbFinance.SettleDebtResponse{Success: true},
	}
	notif := &mockNotificationClient{}
	r := setupFinanceRouterWithNotifications(finance, notif)

	body, _ := json.Marshal(map[string]interface{}{
		"to_user_id": 2,
		"amount":     25.50,
	})
	req, _ := http.NewRequest(http.MethodPost, "/households/1/settle", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d (body=%s)", w.Code, w.Body.String())
	}
	if len(notif.createdCalls) != 1 {
		t.Fatalf("expected 1 notification, got %d", len(notif.createdCalls))
	}
	call := notif.createdCalls[0]
	if call.UserId != 2 {
		t.Errorf("notification.UserId: got %d, want 2 (the recipient)", call.UserId)
	}
	if call.Type != "debt_settled" {
		t.Errorf("notification.Type: got %q, want \"debt_settled\"", call.Type)
	}
	if !strings.Contains(call.Body, "25.50") {
		t.Errorf("notification.Body should mention the amount 25.50, got %q", call.Body)
	}
	if !strings.Contains(call.Body, "#1") {
		t.Errorf("notification.Body should reference the settling user #1, got %q", call.Body)
	}
}

func TestSettleDebt_NoNotificationOnGRPCError(t *testing.T) {
	finance := &mockFinanceClient{
		settleDebtErr: status.Error(codes.Internal, "db down"),
	}
	notif := &mockNotificationClient{}
	r := setupFinanceRouterWithNotifications(finance, notif)

	body, _ := json.Marshal(map[string]interface{}{
		"to_user_id": 2,
		"amount":     10.0,
	})
	req, _ := http.NewRequest(http.MethodPost, "/households/1/settle", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", w.Code)
	}
	if len(notif.createdCalls) != 0 {
		t.Errorf("expected 0 notifications when settle fails, got %d", len(notif.createdCalls))
	}
}

func TestSettleDebt_NoNotificationOnSelfSettle(t *testing.T) {
	finance := &mockFinanceClient{
		settleDebtRes: &pbFinance.SettleDebtResponse{Success: true},
	}
	notif := &mockNotificationClient{}
	r := setupFinanceRouterWithNotifications(finance, notif)

	// to_user_id == authenticated user (1): nonsense payment to oneself.
	body, _ := json.Marshal(map[string]interface{}{
		"to_user_id": 1,
		"amount":     10.0,
	})
	req, _ := http.NewRequest(http.MethodPost, "/households/1/settle", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if len(notif.createdCalls) != 0 {
		t.Errorf("expected 0 notifications for self-settle, got %d", len(notif.createdCalls))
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

func TestGetPairwiseBalances(t *testing.T) {
	mockClient := &mockFinanceClient{
		getPairBalancesRes: &pbFinance.GetPairwiseBalancesResponse{
			Balances: []*pbFinance.PairBalance{
				{OtherUserId: 2, Amount: 7.50},
				{OtherUserId: 3, Amount: -3.00},
			},
		},
	}
	handler := handlers.NewGatewayHandler(nil, nil, mockClient, nil, nil)
	r := setupFinanceRouter(handler)

	req, _ := http.NewRequest(http.MethodGet, "/households/1/balance/pair-wise", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Errorf("expected 200, got %d", w.Code)
	}

	mockClient.getPairBalancesErr = status.Error(codes.Internal, "error")
	w2 := httptest.NewRecorder()
	r.ServeHTTP(w2, req)
	if w2.Code != http.StatusInternalServerError {
		t.Errorf("expected 500, got %d", w2.Code)
	}
}

func TestGetPairwiseBreakdown(t *testing.T) {
	mockClient := &mockFinanceClient{
		getBreakdownRes: &pbFinance.GetPairwiseBreakdownResponse{
			Items: []*pbFinance.PairExpenseDetail{
				{ExpenseId: 1, Description: "Beer", Amount: 5.0, Direction: "I_PAID_FOR_THEM"},
			},
		},
	}
	handler := handlers.NewGatewayHandler(nil, nil, mockClient, nil, nil)
	r := setupFinanceRouter(handler)

	req, _ := http.NewRequest(http.MethodGet, "/households/1/balance/with/2", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Errorf("expected 200, got %d", w.Code)
	}

	// invalid other_user_id
	req2, _ := http.NewRequest(http.MethodGet, "/households/1/balance/with/0", nil)
	w2 := httptest.NewRecorder()
	r.ServeHTTP(w2, req2)
	if w2.Code != http.StatusBadRequest {
		t.Errorf("expected 400 for invalid other_user_id, got %d", w2.Code)
	}
}
