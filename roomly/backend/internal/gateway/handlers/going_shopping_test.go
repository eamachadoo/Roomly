package handlers_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/gateway/handlers"
	pbHousehold "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
	pbNotif "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/notification/v1"
	pbShopping "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/shopping/v1"
	"github.com/gin-gonic/gin"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

// mockShoppingClient is the minimal shopping client stub the going-shopping
// handler needs (just GetShoppingItems for the item-count display).
type mockShoppingClient struct {
	pbShopping.ShoppingServiceClient
	getItemsRes *pbShopping.GetShoppingItemsResponse
	getItemsErr error
}

func (m *mockShoppingClient) GetShoppingItems(ctx context.Context, in *pbShopping.GetShoppingItemsRequest, opts ...grpc.CallOption) (*pbShopping.GetShoppingItemsResponse, error) {
	return m.getItemsRes, m.getItemsErr
}

// notifClientWithLookup extends the standard mockNotificationClient (defined
// in finance_handlers_test.go) with a configurable GetByTypeAndEntity used by
// the going-shopping idempotency check.
type notifClientWithLookup struct {
	pbNotif.NotificationServiceClient
	createdCalls     []*pbNotif.CreateNotificationRequest
	existingByEntity map[int64][]*pbNotif.Notification // keyed by EntityID
}

func (m *notifClientWithLookup) CreateNotification(ctx context.Context, in *pbNotif.CreateNotificationRequest, opts ...grpc.CallOption) (*pbNotif.CreateNotificationResponse, error) {
	m.createdCalls = append(m.createdCalls, in)
	return &pbNotif.CreateNotificationResponse{}, nil
}

func (m *notifClientWithLookup) GetByTypeAndEntity(ctx context.Context, in *pbNotif.GetByTypeAndEntityRequest, opts ...grpc.CallOption) (*pbNotif.GetByTypeAndEntityResponse, error) {
	return &pbNotif.GetByTypeAndEntityResponse{Notifications: m.existingByEntity[in.EntityId]}, nil
}

func setupGoingShoppingRouter(
	hh pbHousehold.HouseholdServiceClient,
	shopping pbShopping.ShoppingServiceClient,
	notif pbNotif.NotificationServiceClient,
) *gin.Engine {
	h := handlers.NewGatewayHandler(hh, nil, nil, notif, shopping)
	gin.SetMode(gin.TestMode)
	r := gin.New()
	mockAuth := func(c *gin.Context) {
		c.Set("userID", uint(1))
		c.Next()
	}
	protected := r.Group("/")
	protected.Use(mockAuth)
	protected.POST("/households/:household_id/shopping/going", h.AnnounceGoingShopping)
	return r
}

func fourMemberHousehold() *pbHousehold.GetHouseholdResponse {
	return &pbHousehold.GetHouseholdResponse{
		Household: &pbHousehold.Household{
			Id:   7,
			Name: "Casa Roomly",
			Members: []*pbHousehold.User{
				{Id: 1, Name: "Alice"},
				{Id: 2, Name: "Bob"},
				{Id: 3, Name: "Carla"},
				{Id: 4, Name: "Dan"},
			},
		},
	}
}

func TestAnnounceGoingShopping_FansOutWithShopperNameAndItemCount(t *testing.T) {
	hh := &mockHouseholdClient{getHouseholdRes: fourMemberHousehold()}
	shopping := &mockShoppingClient{
		getItemsRes: &pbShopping.GetShoppingItemsResponse{
			Items: []*pbShopping.ShoppingItem{
				{Id: 1, Name: "Milk"}, {Id: 2, Name: "Bread"}, {Id: 3, Name: "Eggs"},
				{Id: 4, Name: "Pasta"}, {Id: 5, Name: "Sauce"}, {Id: 6, Name: "Cheese"},
				{Id: 7, Name: "Apples"},
			},
		},
	}
	notif := &notifClientWithLookup{}
	r := setupGoingShoppingRouter(hh, shopping, notif)

	req, _ := http.NewRequest(http.MethodPost, "/households/7/shopping/going", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d (body=%s)", w.Code, w.Body.String())
	}
	if len(notif.createdCalls) != 3 {
		t.Fatalf("expected 3 notifications (one per non-shopper member), got %d", len(notif.createdCalls))
	}
	recipients := map[int64]bool{}
	for _, c := range notif.createdCalls {
		if c.Type != "going_shopping" {
			t.Errorf("type: got %q, want \"going_shopping\"", c.Type)
		}
		if !strings.Contains(c.Body, "Alice") {
			t.Errorf("body should name the shopper (Alice), got %q", c.Body)
		}
		if !strings.Contains(c.Body, "7") {
			t.Errorf("body should mention the item count (7), got %q", c.Body)
		}
		// EntityId encodes the shopper's user_id so future runs can dedup per shopper.
		if c.EntityId != 1 {
			t.Errorf("EntityId: got %d, want 1 (shopper user_id for dedup)", c.EntityId)
		}
		recipients[c.UserId] = true
	}
	if recipients[1] {
		t.Error("the shopper (user 1) should NOT receive their own notification")
	}
	for _, want := range []int64{2, 3, 4} {
		if !recipients[want] {
			t.Errorf("expected a notification for user %d, none found", want)
		}
	}
}

func TestAnnounceGoingShopping_IdempotentWithinTheSameDay(t *testing.T) {
	hh := &mockHouseholdClient{getHouseholdRes: fourMemberHousehold()}
	shopping := &mockShoppingClient{
		getItemsRes: &pbShopping.GetShoppingItemsResponse{Items: []*pbShopping.ShoppingItem{{Id: 1}}},
	}
	// Already a notification for this shopper (EntityId=1) today.
	notif := &notifClientWithLookup{
		existingByEntity: map[int64][]*pbNotif.Notification{
			1: {{Id: 99, Type: "going_shopping", EntityId: 1}},
		},
	}
	r := setupGoingShoppingRouter(hh, shopping, notif)

	req, _ := http.NewRequest(http.MethodPost, "/households/7/shopping/going", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 (idempotent success), got %d", w.Code)
	}
	if len(notif.createdCalls) != 0 {
		t.Errorf("expected 0 new notifications (already sent today), got %d", len(notif.createdCalls))
	}
}

func TestAnnounceGoingShopping_NoNotificationOnShoppingError(t *testing.T) {
	hh := &mockHouseholdClient{getHouseholdRes: fourMemberHousehold()}
	shopping := &mockShoppingClient{getItemsErr: status.Error(codes.Internal, "shopping down")}
	notif := &notifClientWithLookup{}
	r := setupGoingShoppingRouter(hh, shopping, notif)

	req, _ := http.NewRequest(http.MethodPost, "/households/7/shopping/going", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code == http.StatusOK {
		t.Errorf("expected non-200 when shopping fetch fails, got 200")
	}
	if len(notif.createdCalls) != 0 {
		t.Errorf("expected 0 notifications on shopping failure, got %d", len(notif.createdCalls))
	}
}
