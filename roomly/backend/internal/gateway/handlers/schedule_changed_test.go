package handlers_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/gateway/handlers"
	pbChore "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/chore/v1"
	pbHousehold "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
	pbNotification "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/notification/v1"
	"github.com/gin-gonic/gin"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

// joinHouseholdClient extends mockHouseholdClient with a stub for the
// JoinHouseholdByCode RPC so the JoinHouseholdByCode handler test can run.
// Defined here (rather than in handlers_test.go) so it lands together with
// the test that exercises it.
type joinHouseholdClient struct {
	*mockHouseholdClient
	joinRes *pbHousehold.JoinHouseholdByCodeResponse
	joinErr error
}

func (m *joinHouseholdClient) JoinHouseholdByCode(ctx context.Context, in *pbHousehold.JoinHouseholdByCodeRequest, opts ...grpc.CallOption) (*pbHousehold.JoinHouseholdByCodeResponse, error) {
	return m.joinRes, m.joinErr
}

func setupScheduleChangedRouter(
	chore pbChore.ChoreServiceClient,
	hh pbHousehold.HouseholdServiceClient,
	notif pbNotification.NotificationServiceClient,
) *gin.Engine {
	h := handlers.NewGatewayHandler(hh, chore, nil, notif, nil)
	gin.SetMode(gin.TestMode)
	r := gin.New()
	mockAuth := func(c *gin.Context) {
		c.Set("userID", uint(1)) // user #1 is the authenticated caller
		c.Next()
	}
	protected := r.Group("/")
	protected.Use(mockAuth)
	protected.POST("/households/:household_id/chores", h.CreateChore)
	protected.POST("/households/:household_id/availability", h.SetUserAvailability)
	protected.POST("/households/join", h.JoinHouseholdByCode)
	return r
}

func threeMemberHousehold() *pbHousehold.GetHouseholdResponse {
	return &pbHousehold.GetHouseholdResponse{
		Household: &pbHousehold.Household{
			Id: 7,
			Members: []*pbHousehold.User{
				{Id: 1, Name: "Alice"},
				{Id: 2, Name: "Bob"},
				{Id: 3, Name: "Carla"},
			},
		},
	}
}

// ---- CreateChore -------------------------------------------------------------

func TestCreateChore_FiresScheduleChangedToOtherMembers(t *testing.T) {
	chore := &mockChoreClient{
		createChoreRes: &pbChore.CreateChoreResponse{
			Chore: &pbChore.Chore{Id: 1, Name: "Vacuum", Difficulty: 3},
		},
	}
	hh := &mockHouseholdClient{getHouseholdRes: threeMemberHousehold()}
	notif := &mockNotificationClient{}
	r := setupScheduleChangedRouter(chore, hh, notif)

	body, _ := json.Marshal(map[string]interface{}{"name": "Vacuum", "difficulty": 3})
	req, _ := http.NewRequest(http.MethodPost, "/households/7/chores", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusCreated {
		t.Fatalf("expected 201, got %d (body=%s)", w.Code, w.Body.String())
	}
	if len(notif.createdCalls) != 2 {
		t.Fatalf("expected 2 schedule_changed notifications (one per non-caller member), got %d", len(notif.createdCalls))
	}
	recipients := map[int64]bool{}
	for _, c := range notif.createdCalls {
		if c.Type != "schedule_changed" {
			t.Errorf("type: got %q, want \"schedule_changed\"", c.Type)
		}
		recipients[c.UserId] = true
	}
	if recipients[1] {
		t.Error("the creator (user 1) should NOT receive a schedule_changed notification")
	}
	if !recipients[2] || !recipients[3] {
		t.Errorf("expected recipients 2 and 3, got %v", recipients)
	}
}

func TestCreateChore_NoScheduleChangedOnFailure(t *testing.T) {
	chore := &mockChoreClient{createChoreErr: status.Error(codes.InvalidArgument, "bad input")}
	hh := &mockHouseholdClient{getHouseholdRes: threeMemberHousehold()}
	notif := &mockNotificationClient{}
	r := setupScheduleChangedRouter(chore, hh, notif)

	body, _ := json.Marshal(map[string]interface{}{"name": "", "difficulty": 0})
	req, _ := http.NewRequest(http.MethodPost, "/households/7/chores", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code == http.StatusCreated {
		t.Errorf("expected non-201 when create fails")
	}
	if len(notif.createdCalls) != 0 {
		t.Errorf("expected 0 notifications when create fails, got %d", len(notif.createdCalls))
	}
}

// ---- SetUserAvailability -----------------------------------------------------

func TestSetUserAvailability_FiresScheduleChangedToOtherMembers(t *testing.T) {
	chore := &mockChoreClient{setAvailabilityRes: &pbChore.SetUserAvailabilityResponse{Success: true}}
	hh := &mockHouseholdClient{getHouseholdRes: threeMemberHousehold()}
	notif := &mockNotificationClient{}
	r := setupScheduleChangedRouter(chore, hh, notif)

	body, _ := json.Marshal(map[string]interface{}{"free_slots": map[string][]int{"mon": {9, 10}}})
	req, _ := http.NewRequest(http.MethodPost, "/households/7/availability", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d (body=%s)", w.Code, w.Body.String())
	}
	if len(notif.createdCalls) != 2 {
		t.Fatalf("expected 2 schedule_changed notifications, got %d", len(notif.createdCalls))
	}
	for _, c := range notif.createdCalls {
		if c.Type != "schedule_changed" {
			t.Errorf("type: got %q, want \"schedule_changed\"", c.Type)
		}
		if c.UserId == 1 {
			t.Error("the user who changed their availability should not receive their own notification")
		}
	}
}

// ---- JoinHouseholdByCode -----------------------------------------------------

func TestJoinHouseholdByCode_FiresScheduleChangedToExistingMembers(t *testing.T) {
	// User 1 joins household 7 which already has Bob (2) and Carla (3).
	// Bob and Carla should both get schedule_changed; user 1 (the joiner) should not.
	hhBase := &mockHouseholdClient{
		// GetHousehold returns the household AS IT IS AFTER the join (joiner
		// included in members) — which is what the handler will look up to
		// figure out who else to notify.
		getHouseholdRes: &pbHousehold.GetHouseholdResponse{
			Household: &pbHousehold.Household{
				Id: 7,
				Members: []*pbHousehold.User{
					{Id: 1, Name: "Alice"}, // joiner
					{Id: 2, Name: "Bob"},
					{Id: 3, Name: "Carla"},
				},
			},
		},
	}
	hh := &joinHouseholdClient{
		mockHouseholdClient: hhBase,
		joinRes: &pbHousehold.JoinHouseholdByCodeResponse{
			Household: hhBase.getHouseholdRes.Household,
		},
	}
	notif := &mockNotificationClient{}
	r := setupScheduleChangedRouter(nil, hh, notif)

	body, _ := json.Marshal(map[string]string{"code": "ABC123"})
	req, _ := http.NewRequest(http.MethodPost, "/households/join", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d (body=%s)", w.Code, w.Body.String())
	}
	if len(notif.createdCalls) != 2 {
		t.Fatalf("expected 2 schedule_changed notifications, got %d", len(notif.createdCalls))
	}
	for _, c := range notif.createdCalls {
		if c.Type != "schedule_changed" {
			t.Errorf("type: got %q, want \"schedule_changed\"", c.Type)
		}
		if c.UserId == 1 {
			t.Error("the joiner should not receive their own schedule_changed notification")
		}
	}
}
