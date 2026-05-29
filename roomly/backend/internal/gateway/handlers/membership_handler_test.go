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
	pbHousehold "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
	pbNotif "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/notification/v1"
	"github.com/gin-gonic/gin"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

// mockNotifClientForMembership is a lightweight capturing notification client
// used only by the membership-handler tests so we don't clash with other mocks
// living in this package.
type mockNotifClientForMembership struct {
	pbNotif.NotificationServiceClient
	createdCalls []*pbNotif.CreateNotificationRequest
}

func (m *mockNotifClientForMembership) CreateNotification(ctx context.Context, in *pbNotif.CreateNotificationRequest, opts ...grpc.CallOption) (*pbNotif.CreateNotificationResponse, error) {
	m.createdCalls = append(m.createdCalls, in)
	return &pbNotif.CreateNotificationResponse{}, nil
}

// extendedMockHouseholdClient embeds the existing mockHouseholdClient (defined
// in handlers_test.go) so we get its CreateAccount/Login/etc. stubs for free,
// while adding the new Leave/Remove methods this test needs.
type extendedMockHouseholdClient struct {
	*mockHouseholdClient
	leaveRes      *pbHousehold.LeaveHouseholdResponse
	leaveErr      error
	leaveLastReq  *pbHousehold.LeaveHouseholdRequest
	removeRes     *pbHousehold.RemoveMemberResponse
	removeErr     error
	removeLastReq *pbHousehold.RemoveMemberRequest
}

func (m *extendedMockHouseholdClient) LeaveHousehold(ctx context.Context, in *pbHousehold.LeaveHouseholdRequest, opts ...grpc.CallOption) (*pbHousehold.LeaveHouseholdResponse, error) {
	m.leaveLastReq = in
	return m.leaveRes, m.leaveErr
}

func (m *extendedMockHouseholdClient) RemoveMember(ctx context.Context, in *pbHousehold.RemoveMemberRequest, opts ...grpc.CallOption) (*pbHousehold.RemoveMemberResponse, error) {
	m.removeLastReq = in
	return m.removeRes, m.removeErr
}

func setupMembershipRouter(hc pbHousehold.HouseholdServiceClient, notif pbNotif.NotificationServiceClient) *gin.Engine {
	h := handlers.NewGatewayHandler(hc, nil, nil, notif, nil)
	gin.SetMode(gin.TestMode)
	r := gin.New()
	mockAuth := func(c *gin.Context) {
		c.Set("userID", uint(1)) // user #1 is the authenticated caller
		c.Next()
	}
	protected := r.Group("/")
	protected.Use(mockAuth)
	protected.POST("/households/:household_id/leave", h.LeaveHousehold)
	protected.DELETE("/households/:household_id/members/:user_id", h.RemoveMember)
	return r
}

// ---- LeaveHousehold ----------------------------------------------------------

func TestLeaveHousehold_FansOutMemberLeftToRemainingMembers(t *testing.T) {
	// Household has 4 members: 1 (leaver), 2, 3, 4. Expect 3 notifications.
	mhc := &extendedMockHouseholdClient{
		mockHouseholdClient: &mockHouseholdClient{
			getHouseholdRes: &pbHousehold.GetHouseholdResponse{
				Household: &pbHousehold.Household{
					Id: 7,
					Members: []*pbHousehold.User{
						{Id: 1, Name: "Alice"},
						{Id: 2, Name: "Bob"},
						{Id: 3, Name: "Carla"},
						{Id: 4, Name: "Dan"},
					},
				},
			},
		},
		leaveRes: &pbHousehold.LeaveHouseholdResponse{Success: true},
	}
	notif := &mockNotifClientForMembership{}
	r := setupMembershipRouter(mhc, notif)

	req, _ := http.NewRequest(http.MethodPost, "/households/7/leave", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d (body=%s)", w.Code, w.Body.String())
	}
	if mhc.leaveLastReq == nil {
		t.Fatal("household client LeaveHousehold was never called")
	}
	if mhc.leaveLastReq.UserId != 1 {
		t.Errorf("leave req UserId: got %d, want 1 (the authenticated caller)", mhc.leaveLastReq.UserId)
	}
	if mhc.leaveLastReq.HouseholdId != 7 {
		t.Errorf("leave req HouseholdId: got %d, want 7", mhc.leaveLastReq.HouseholdId)
	}
	if len(notif.createdCalls) != 3 {
		t.Fatalf("expected 3 notifications (one per remaining member), got %d", len(notif.createdCalls))
	}
	recipients := map[int64]bool{}
	for _, c := range notif.createdCalls {
		if c.Type != "member_left" {
			t.Errorf("notification type: got %q, want \"member_left\"", c.Type)
		}
		if !strings.Contains(c.Body, "Alice") {
			t.Errorf("notification body should name the leaver (Alice), got %q", c.Body)
		}
		recipients[c.UserId] = true
	}
	for _, expectedRecipient := range []int64{2, 3, 4} {
		if !recipients[expectedRecipient] {
			t.Errorf("expected a notification addressed to user %d, none found", expectedRecipient)
		}
	}
	if recipients[1] {
		t.Error("the leaver (user 1) should NOT receive their own member_left notification")
	}
}

func TestLeaveHousehold_NoNotificationOnFailure(t *testing.T) {
	mhc := &extendedMockHouseholdClient{
		mockHouseholdClient: &mockHouseholdClient{
			getHouseholdRes: &pbHousehold.GetHouseholdResponse{
				Household: &pbHousehold.Household{Id: 7, Members: []*pbHousehold.User{{Id: 1}, {Id: 2}}},
			},
		},
		leaveErr: status.Error(codes.FailedPrecondition, "owner cannot leave"),
	}
	notif := &mockNotifClientForMembership{}
	r := setupMembershipRouter(mhc, notif)

	req, _ := http.NewRequest(http.MethodPost, "/households/7/leave", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code == http.StatusOK {
		t.Errorf("expected non-200 when leave fails, got 200")
	}
	if len(notif.createdCalls) != 0 {
		t.Errorf("expected 0 notifications when leave fails, got %d", len(notif.createdCalls))
	}
}

// ---- RemoveMember ------------------------------------------------------------

func TestRemoveMember_FansOutMemberLeftAndAlsoNotifiesRemovedUser(t *testing.T) {
	// Owner (1) removes user 3. Expect 3 notifications total:
	//   - user 2 (remaining) gets "member_left"
	//   - user 4 (remaining) gets "member_left"
	//   - user 3 (the removed user) gets "you_were_removed"
	mhc := &extendedMockHouseholdClient{
		mockHouseholdClient: &mockHouseholdClient{
			getHouseholdRes: &pbHousehold.GetHouseholdResponse{
				Household: &pbHousehold.Household{
					Id: 7,
					Members: []*pbHousehold.User{
						{Id: 1, Name: "Alice"},
						{Id: 2, Name: "Bob"},
						{Id: 3, Name: "Carla"},
						{Id: 4, Name: "Dan"},
					},
				},
			},
		},
		removeRes: &pbHousehold.RemoveMemberResponse{Success: true},
	}
	notif := &mockNotifClientForMembership{}
	r := setupMembershipRouter(mhc, notif)

	body, _ := json.Marshal(map[string]int64{}) // no body needed; target in URL
	req, _ := http.NewRequest(http.MethodDelete, "/households/7/members/3", bytes.NewBuffer(body))
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d (body=%s)", w.Code, w.Body.String())
	}
	if mhc.removeLastReq == nil {
		t.Fatal("household client RemoveMember was never called")
	}
	if mhc.removeLastReq.OwnerUserId != 1 || mhc.removeLastReq.TargetUserId != 3 {
		t.Errorf("remove req: got owner=%d target=%d, want 1/3", mhc.removeLastReq.OwnerUserId, mhc.removeLastReq.TargetUserId)
	}
	if len(notif.createdCalls) != 3 {
		t.Fatalf("expected 3 notifications, got %d", len(notif.createdCalls))
	}
	byRecipient := map[int64]string{}
	for _, c := range notif.createdCalls {
		byRecipient[c.UserId] = c.Type
	}
	if byRecipient[2] != "member_left" {
		t.Errorf("user 2 should get member_left, got %q", byRecipient[2])
	}
	if byRecipient[4] != "member_left" {
		t.Errorf("user 4 should get member_left, got %q", byRecipient[4])
	}
	if byRecipient[3] != "you_were_removed" {
		t.Errorf("removed user 3 should get you_were_removed, got %q", byRecipient[3])
	}
	if _, present := byRecipient[1]; present {
		t.Error("owner (user 1) should not get a self-notification")
	}
}

func TestRemoveMember_NoNotificationOnFailure(t *testing.T) {
	mhc := &extendedMockHouseholdClient{
		mockHouseholdClient: &mockHouseholdClient{
			getHouseholdRes: &pbHousehold.GetHouseholdResponse{
				Household: &pbHousehold.Household{Id: 7, Members: []*pbHousehold.User{{Id: 1}, {Id: 3}}},
			},
		},
		removeErr: status.Error(codes.PermissionDenied, "only owner can remove"),
	}
	notif := &mockNotifClientForMembership{}
	r := setupMembershipRouter(mhc, notif)

	req, _ := http.NewRequest(http.MethodDelete, "/households/7/members/3", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code == http.StatusOK {
		t.Errorf("expected non-200 when remove fails, got 200")
	}
	if len(notif.createdCalls) != 0 {
		t.Errorf("expected 0 notifications when remove fails, got %d", len(notif.createdCalls))
	}
}
