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
	"github.com/gin-gonic/gin"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type mockChoreClient struct {
	pbChore.ChoreServiceClient
	createChoreRes     *pbChore.CreateChoreResponse
	createChoreErr     error
	getChoresRes       *pbChore.GetHouseholdChoresResponse
	getChoresErr       error
	getScheduleRes     *pbChore.GetScheduleResponse
	getScheduleErr     error
	setAvailabilityRes *pbChore.SetUserAvailabilityResponse
	setAvailabilityErr error
	completeChoreRes   *pbChore.CompleteChoreResponse
	completeChoreErr   error
}

func (m *mockChoreClient) CreateChore(ctx context.Context, in *pbChore.CreateChoreRequest, opts ...grpc.CallOption) (*pbChore.CreateChoreResponse, error) {
	return m.createChoreRes, m.createChoreErr
}
func (m *mockChoreClient) GetHouseholdChores(ctx context.Context, in *pbChore.GetHouseholdChoresRequest, opts ...grpc.CallOption) (*pbChore.GetHouseholdChoresResponse, error) {
	return m.getChoresRes, m.getChoresErr
}
func (m *mockChoreClient) GetSchedule(ctx context.Context, in *pbChore.GetScheduleRequest, opts ...grpc.CallOption) (*pbChore.GetScheduleResponse, error) {
	return m.getScheduleRes, m.getScheduleErr
}
func (m *mockChoreClient) SetUserAvailability(ctx context.Context, in *pbChore.SetUserAvailabilityRequest, opts ...grpc.CallOption) (*pbChore.SetUserAvailabilityResponse, error) {
	return m.setAvailabilityRes, m.setAvailabilityErr
}
func (m *mockChoreClient) CompleteChore(ctx context.Context, in *pbChore.CompleteChoreRequest, opts ...grpc.CallOption) (*pbChore.CompleteChoreResponse, error) {
	return m.completeChoreRes, m.completeChoreErr
}

func setupChoreRouter(h *handlers.GatewayHandler) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()

	mockAuth := func(c *gin.Context) {
		c.Set("userID", uint(1))
		c.Next()
	}

	protected := r.Group("/")
	protected.Use(mockAuth)
	{
		protected.POST("/households/:household_id/chores", h.CreateChore)
		protected.GET("/households/:household_id/chores", h.GetHouseholdChores)
		protected.GET("/households/:household_id/schedule", h.GetSchedule)
		protected.POST("/households/:household_id/availability", h.SetUserAvailability)
		protected.POST("/chores/assignments/:assignment_id/complete", h.CompleteChore)
	}

	return r
}

func TestCreateChore(t *testing.T) {
	mockClient := &mockChoreClient{
		createChoreRes: &pbChore.CreateChoreResponse{
			Chore: &pbChore.Chore{Id: 1, Name: "Vacuum", Difficulty: 3},
		},
	}
	handler := handlers.NewGatewayHandler(nil, mockClient, nil, nil, nil)
	r := setupChoreRouter(handler)

	tests := []struct {
		name           string
		body           interface{}
		mockErr        error
		expectedStatus int
	}{
		{
			name: "Valid Request",
			body: map[string]interface{}{
				"name":        "Vacuum",
				"description": "Living room",
				"difficulty":  3,
			},
			expectedStatus: http.StatusCreated,
		},
		{
			name:           "Invalid JSON",
			body:           "{invalid json",
			expectedStatus: http.StatusBadRequest,
		},
		{
			name: "gRPC Error",
			body: map[string]interface{}{
				"name":       "",
				"difficulty": 0,
			},
			mockErr:        status.Error(codes.InvalidArgument, "invalid difficulty"),
			expectedStatus: http.StatusInternalServerError,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			mockClient.createChoreErr = tc.mockErr

			var bodyBytes []byte
			if str, ok := tc.body.(string); ok {
				bodyBytes = []byte(str)
			} else {
				bodyBytes, _ = json.Marshal(tc.body)
			}

			req, _ := http.NewRequest(http.MethodPost, "/households/1/chores", bytes.NewBuffer(bodyBytes))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()

			r.ServeHTTP(w, req)

			if w.Code != tc.expectedStatus {
				t.Errorf("expected status %d, got %d", tc.expectedStatus, w.Code)
			}
		})
	}
}

func TestGetSchedule(t *testing.T) {
	mockClient := &mockChoreClient{
		getScheduleRes: &pbChore.GetScheduleResponse{
			Assignments: []*pbChore.ChoreAssignment{},
		},
	}
	handler := handlers.NewGatewayHandler(nil, mockClient, nil, nil, nil)
	r := setupChoreRouter(handler)

	tests := []struct {
		name           string
		url            string
		mockErr        error
		expectedStatus int
	}{
		{
			name:           "Valid Request",
			url:            "/households/1/schedule?week=2026-W15",
			expectedStatus: http.StatusOK,
		},
		{
			name:           "Missing Week Parameter",
			url:            "/households/1/schedule",
			expectedStatus: http.StatusBadRequest,
		},
		{
			name:           "gRPC Error",
			url:            "/households/1/schedule?week=invalid",
			mockErr:        status.Error(codes.InvalidArgument, "invalid week"),
			expectedStatus: http.StatusInternalServerError,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			mockClient.getScheduleErr = tc.mockErr

			req, _ := http.NewRequest(http.MethodGet, tc.url, nil)
			w := httptest.NewRecorder()

			r.ServeHTTP(w, req)

			if w.Code != tc.expectedStatus {
				t.Errorf("expected status %d, got %d", tc.expectedStatus, w.Code)
			}
		})
	}
}

func TestGetHouseholdChores(t *testing.T) {
	mockClient := &mockChoreClient{
		getChoresRes: &pbChore.GetHouseholdChoresResponse{
			Chores: []*pbChore.Chore{{Id: 1, Name: "Dishes"}},
		},
	}
	handler := handlers.NewGatewayHandler(nil, mockClient, nil, nil, nil)
	r := setupChoreRouter(handler)

	req, _ := http.NewRequest(http.MethodGet, "/households/1/chores", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Errorf("expected 200, got %d", w.Code)
	}

	// Error
	mockClient.getChoresErr = status.Error(codes.Internal, "db error")
	w2 := httptest.NewRecorder()
	r.ServeHTTP(w2, req)
	if w2.Code != http.StatusInternalServerError {
		t.Errorf("expected 500, got %d", w2.Code)
	}
}

func TestSetUserAvailability(t *testing.T) {
	mockClient := &mockChoreClient{
		setAvailabilityRes: &pbChore.SetUserAvailabilityResponse{Success: true},
	}
	handler := handlers.NewGatewayHandler(nil, mockClient, nil, nil, nil)
	r := setupChoreRouter(handler)

	body := map[string]interface{}{
		"schedule": map[string]interface{}{
			"available_days": []string{"Monday", "Wednesday"},
			"is_unavailable": false,
		},
	}
	bodyBytes, _ := json.Marshal(body)
	req, _ := http.NewRequest(http.MethodPost, "/households/1/availability", bytes.NewBuffer(bodyBytes))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Errorf("expected 200, got %d", w.Code)
	}
}

func TestCompleteChore(t *testing.T) {
	mockClient := &mockChoreClient{
		completeChoreRes: &pbChore.CompleteChoreResponse{Success: true},
	}
	handler := handlers.NewGatewayHandler(nil, mockClient, nil, nil, nil)
	r := setupChoreRouter(handler)

	req, _ := http.NewRequest(http.MethodPost, "/chores/assignments/1/complete", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Errorf("expected 200, got %d", w.Code)
	}

	// Error
	mockClient.completeChoreErr = status.Error(codes.NotFound, "assignment not found")
	w2 := httptest.NewRecorder()
	r.ServeHTTP(w2, req)
	if w2.Code != http.StatusInternalServerError {
		t.Errorf("expected 500, got %d", w2.Code)
	}
}
