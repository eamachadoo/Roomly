package handlers_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/gateway/handlers"
	pbFinance "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/finance/v1"
	pbNotif "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/notification/v1"
	"github.com/gin-gonic/gin"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

// mockNotifClient captures CreateNotification calls and serves canned
// GetByTypeAndEntity responses so we can test idempotency directly.
type mockNotifClient struct {
	pbNotif.NotificationServiceClient
	createdCalls []*pbNotif.CreateNotificationRequest
	// Keyed by (UserID, Type, EntityID). If a key has a non-empty slice, the
	// handler should treat the notification as already sent and skip creation.
	existingByEntity map[string][]*pbNotif.Notification
}

func entityKey(userID int64, notifType string, entityID int64) string {
	return string(rune(userID)) + "|" + notifType + "|" + string(rune(entityID))
}

func (m *mockNotifClient) CreateNotification(ctx context.Context, in *pbNotif.CreateNotificationRequest, opts ...grpc.CallOption) (*pbNotif.CreateNotificationResponse, error) {
	m.createdCalls = append(m.createdCalls, in)
	return &pbNotif.CreateNotificationResponse{}, nil
}

func (m *mockNotifClient) GetByTypeAndEntity(ctx context.Context, in *pbNotif.GetByTypeAndEntityRequest, opts ...grpc.CallOption) (*pbNotif.GetByTypeAndEntityResponse, error) {
	key := entityKey(in.UserId, in.Type, in.EntityId)
	return &pbNotif.GetByTypeAndEntityResponse{Notifications: m.existingByEntity[key]}, nil
}

func setupAgingRouter(financeClient pbFinance.FinanceServiceClient, notifClient pbNotif.NotificationServiceClient) *gin.Engine {
	h := handlers.NewGatewayHandler(nil, nil, financeClient, notifClient, nil)
	gin.SetMode(gin.TestMode)
	r := gin.New()
	mockAuth := func(c *gin.Context) {
		c.Set("userID", uint(1))
		c.Next()
	}
	protected := r.Group("/")
	protected.Use(mockAuth)
	protected.POST("/households/:household_id/expenses/check-aging", h.CheckAgingDebts)
	return r
}

func TestCheckAgingDebts_CreatesOneNotifPerAgingDebt(t *testing.T) {
	finance := &mockFinanceClient{
		getAgingDebtsRes: &pbFinance.GetAgingDebtsResponse{
			Debts: []*pbFinance.AgingDebt{
				{DebtorUserId: 2, CreditorUserId: 1, Amount: 15.50, OldestExpenseAt: "2026-05-18T09:30:00Z"},
				{DebtorUserId: 3, CreditorUserId: 1, Amount: 7.00, OldestExpenseAt: "2026-05-17T09:30:00Z"},
			},
		},
	}
	notif := &mockNotifClient{}
	r := setupAgingRouter(finance, notif)

	req, _ := http.NewRequest(http.MethodPost, "/households/1/expenses/check-aging", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d (body=%s)", w.Code, w.Body.String())
	}
	if len(notif.createdCalls) != 2 {
		t.Fatalf("expected 2 notifications, got %d", len(notif.createdCalls))
	}
	// Both notifications go to the DEBTORS (the ones who owe), typed debt_aging.
	debtors := map[int64]bool{notif.createdCalls[0].UserId: true, notif.createdCalls[1].UserId: true}
	if !debtors[2] || !debtors[3] {
		t.Errorf("expected notifications addressed to debtors 2 and 3, got %v", debtors)
	}
	if notif.createdCalls[0].Type != "debt_aging" {
		t.Errorf("type: got %q, want \"debt_aging\"", notif.createdCalls[0].Type)
	}
	// Idempotency: the EntityId should encode the creditor so future runs can dedup.
	for _, c := range notif.createdCalls {
		if c.EntityId == 0 {
			t.Errorf("notification.EntityId should be non-zero (creditor id) for idempotency, got 0")
		}
	}
}

func TestCheckAgingDebts_SkipsIfNotifAlreadySentToday(t *testing.T) {
	finance := &mockFinanceClient{
		getAgingDebtsRes: &pbFinance.GetAgingDebtsResponse{
			Debts: []*pbFinance.AgingDebt{
				{DebtorUserId: 2, CreditorUserId: 1, Amount: 15.50, OldestExpenseAt: "2026-05-18T09:30:00Z"},
			},
		},
	}
	notif := &mockNotifClient{
		existingByEntity: map[string][]*pbNotif.Notification{
			// One already exists for (debtor=2, debt_aging, creditor=1)
			entityKey(2, "debt_aging", 1): {{Id: 99, UserId: 2, Type: "debt_aging", EntityId: 1}},
		},
	}
	r := setupAgingRouter(finance, notif)

	req, _ := http.NewRequest(http.MethodPost, "/households/1/expenses/check-aging", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	if len(notif.createdCalls) != 0 {
		t.Errorf("expected 0 new notifications (already-sent), got %d", len(notif.createdCalls))
	}
}

func TestCheckAgingDebts_FinanceErrorReturns500(t *testing.T) {
	finance := &mockFinanceClient{
		getAgingDebtsErr: status.Error(codes.Internal, "finance down"),
	}
	notif := &mockNotifClient{}
	r := setupAgingRouter(finance, notif)

	req, _ := http.NewRequest(http.MethodPost, "/households/1/expenses/check-aging", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusInternalServerError {
		t.Errorf("expected 500, got %d", w.Code)
	}
	if len(notif.createdCalls) != 0 {
		t.Errorf("expected 0 notifications when finance fails, got %d", len(notif.createdCalls))
	}
}
