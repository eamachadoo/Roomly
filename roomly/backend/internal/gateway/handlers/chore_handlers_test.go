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
	"github.com/gin-gonic/gin"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type mockChoreClient struct {
	pbChore.ChoreServiceClient
	createChoreRes      *pbChore.CreateChoreResponse
	createChoreErr      error
	getChoresRes        *pbChore.GetHouseholdChoresResponse
	getChoresErr        error
	getScheduleRes      *pbChore.GetScheduleResponse
	getScheduleErr      error
	setAvailabilityRes  *pbChore.SetUserAvailabilityResponse
	setAvailabilityErr  error
	completeChoreRes    *pbChore.CompleteChoreResponse
	completeChoreErr    error
	getFairnessRes      *pbChore.GetFairnessScoresResponse
	getFairnessErr      error
	getFairnessLastReq  *pbChore.GetFairnessScoresRequest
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
func (m *mockChoreClient) GetFairnessScores(ctx context.Context, in *pbChore.GetFairnessScoresRequest, opts ...grpc.CallOption) (*pbChore.GetFairnessScoresResponse, error) {
	m.getFairnessLastReq = in
	return m.getFairnessRes, m.getFairnessErr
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
		protected.GET("/households/:household_id/fairness", h.GetFairnessScores)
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
		"free_slots": map[string]interface{}{
			"mon": []int{9, 10},
			"wed": []int{14, 15},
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

// setupFairnessRouter wires household + chore clients into the gateway so
// /households/:id/fairness can be exercised end-to-end (handler + JSON shape).
func setupFairnessRouter(choreClient pbChore.ChoreServiceClient, householdClient pbHousehold.HouseholdServiceClient) *gin.Engine {
	h := handlers.NewGatewayHandler(householdClient, choreClient, nil, nil, nil)
	gin.SetMode(gin.TestMode)
	r := gin.New()
	mockAuth := func(c *gin.Context) {
		c.Set("userID", uint(1))
		c.Next()
	}
	protected := r.Group("/")
	protected.Use(mockAuth)
	protected.GET("/households/:household_id/fairness", h.GetFairnessScores)
	return r
}

func TestGetFairnessScores_SuccessEnrichesWithMemberNames(t *testing.T) {
	chore := &mockChoreClient{
		getFairnessRes: &pbChore.GetFairnessScoresResponse{
			Scores: []*pbChore.MemberFairness{
				{UserId: 10, CompletedDifficulty: 30, CompletedCount: 6, Share: 0.6, FairShare: 0.5, Ratio: 1.2},
				{UserId: 11, CompletedDifficulty: 20, CompletedCount: 4, Share: 0.4, FairShare: 0.5, Ratio: 0.8},
			},
			TotalDifficulty: 50,
			SinceDay:        "2026-04-30",
		},
	}
	household := &mockHouseholdClient{
		getHouseholdRes: &pbHousehold.GetHouseholdResponse{
			Household: &pbHousehold.Household{
				Id: 1,
				Members: []*pbHousehold.User{
					{Id: 10, Name: "Alice", Email: "alice@test.app"},
					{Id: 11, Name: "", Email: "bob@test.app"}, // empty name → falls back to email
				},
			},
		},
	}
	r := setupFairnessRouter(chore, household)

	req, _ := http.NewRequest(http.MethodGet, "/households/1/fairness", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d (body=%s)", w.Code, w.Body.String())
	}

	var out struct {
		HouseholdID   int64 `json:"household_id"`
		Days          int   `json:"days"`
		TotalDuration int32 `json:"total_duration"` // renamed from total_difficulty in main
		Scores        []struct {
			UserID              int64   `json:"user_id"`
			Name                string  `json:"name"`
			CompletedDifficulty int32   `json:"completed_difficulty"`
			Ratio               float64 `json:"ratio"`
		} `json:"scores"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
		t.Fatalf("response not valid JSON: %v\nbody=%s", err, w.Body.String())
	}
	if out.HouseholdID != 1 {
		t.Errorf("household_id: got %d, want 1", out.HouseholdID)
	}
	if out.Days != 28 {
		t.Errorf("days should default to 28, got %d", out.Days)
	}
	if out.TotalDuration != 50 {
		t.Errorf("total_duration: got %d, want 50", out.TotalDuration)
	}
	if len(out.Scores) != 2 {
		t.Fatalf("expected 2 scores, got %d", len(out.Scores))
	}
	if out.Scores[0].Name != "Alice" {
		t.Errorf("scores[0].name: got %q, want \"Alice\" (enriched from household)", out.Scores[0].Name)
	}
	if out.Scores[1].Name != "bob@test.app" {
		t.Errorf("scores[1].name: got %q, want email fallback \"bob@test.app\"", out.Scores[1].Name)
	}
	if out.Scores[0].Ratio != 1.2 {
		t.Errorf("scores[0].ratio: got %f, want 1.2", out.Scores[0].Ratio)
	}
}

func TestGetFairnessScores_DaysQueryParamIsPassedThrough(t *testing.T) {
	chore := &mockChoreClient{
		getFairnessRes: &pbChore.GetFairnessScoresResponse{
			Scores: []*pbChore.MemberFairness{}, TotalDifficulty: 0, SinceDay: "2025-01-01",
		},
	}
	household := &mockHouseholdClient{
		getHouseholdRes: &pbHousehold.GetHouseholdResponse{
			Household: &pbHousehold.Household{Id: 1, Members: []*pbHousehold.User{{Id: 10}}},
		},
	}
	r := setupFairnessRouter(chore, household)

	req, _ := http.NewRequest(http.MethodGet, "/households/1/fairness?days=14", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	if chore.getFairnessLastReq == nil {
		t.Fatal("chore client was not called")
	}
	if chore.getFairnessLastReq.SinceDay == "" {
		t.Error("SinceDay should be a non-empty ISO date derived from days=14")
	}
	// Verify days propagated to the JSON response so the frontend can display it.
	var out struct {
		Days int `json:"days"`
	}
	_ = json.Unmarshal(w.Body.Bytes(), &out)
	if out.Days != 14 {
		t.Errorf("days in response: got %d, want 14", out.Days)
	}
}

func TestGetFairnessScores_HouseholdClientErrorReturns500(t *testing.T) {
	chore := &mockChoreClient{}
	household := &mockHouseholdClient{
		getHouseholdErr: status.Error(codes.Internal, "household service down"),
	}
	r := setupFairnessRouter(chore, household)

	req, _ := http.NewRequest(http.MethodGet, "/households/1/fairness", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusInternalServerError {
		t.Errorf("expected 500 when household lookup fails, got %d", w.Code)
	}
	if chore.getFairnessLastReq != nil {
		t.Error("chore client should NOT be called when household lookup fails")
	}
}

func TestGetFairnessScores_ChoreClientErrorReturns500(t *testing.T) {
	chore := &mockChoreClient{
		getFairnessErr: status.Error(codes.Internal, "chore service down"),
	}
	household := &mockHouseholdClient{
		getHouseholdRes: &pbHousehold.GetHouseholdResponse{
			Household: &pbHousehold.Household{Id: 1, Members: []*pbHousehold.User{{Id: 10}}},
		},
	}
	r := setupFairnessRouter(chore, household)

	req, _ := http.NewRequest(http.MethodGet, "/households/1/fairness", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusInternalServerError {
		t.Errorf("expected 500 when chore fairness call fails, got %d", w.Code)
	}
}
