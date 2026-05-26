package handlers_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/gateway/handlers"
	pbHousehold "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
	"github.com/gin-gonic/gin"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type mockHouseholdClient struct {
	pbHousehold.HouseholdServiceClient
	createAccountRes   *pbHousehold.CreateAccountResponse
	createAccountErr   error
	loginRes           *pbHousehold.LoginResponse
	loginErr           error
	customizeRes       *pbHousehold.CustomizeAccountResponse
	customizeErr       error
	createHouseholdRes *pbHousehold.CreateHouseholdResponse
	createHouseholdErr error
	inviteUserRes      *pbHousehold.InviteUserResponse
	inviteUserErr      error
	updateConfigRes    *pbHousehold.UpdateHouseholdConfigResponse
	updateConfigErr    error
	getHouseholdRes    *pbHousehold.GetHouseholdResponse
	getHouseholdErr    error
}

func (m *mockHouseholdClient) CreateAccount(ctx context.Context, in *pbHousehold.CreateAccountRequest, opts ...grpc.CallOption) (*pbHousehold.CreateAccountResponse, error) {
	return m.createAccountRes, m.createAccountErr
}
func (m *mockHouseholdClient) Login(ctx context.Context, in *pbHousehold.LoginRequest, opts ...grpc.CallOption) (*pbHousehold.LoginResponse, error) {
	return m.loginRes, m.loginErr
}
func (m *mockHouseholdClient) CustomizeAccount(ctx context.Context, in *pbHousehold.CustomizeAccountRequest, opts ...grpc.CallOption) (*pbHousehold.CustomizeAccountResponse, error) {
	return m.customizeRes, m.customizeErr
}
func (m *mockHouseholdClient) CreateHousehold(ctx context.Context, in *pbHousehold.CreateHouseholdRequest, opts ...grpc.CallOption) (*pbHousehold.CreateHouseholdResponse, error) {
	return m.createHouseholdRes, m.createHouseholdErr
}
func (m *mockHouseholdClient) InviteUser(ctx context.Context, in *pbHousehold.InviteUserRequest, opts ...grpc.CallOption) (*pbHousehold.InviteUserResponse, error) {
	return m.inviteUserRes, m.inviteUserErr
}
func (m *mockHouseholdClient) UpdateHouseholdConfig(ctx context.Context, in *pbHousehold.UpdateHouseholdConfigRequest, opts ...grpc.CallOption) (*pbHousehold.UpdateHouseholdConfigResponse, error) {
	return m.updateConfigRes, m.updateConfigErr
}
func (m *mockHouseholdClient) GetHousehold(ctx context.Context, in *pbHousehold.GetHouseholdRequest, opts ...grpc.CallOption) (*pbHousehold.GetHouseholdResponse, error) {
	return m.getHouseholdRes, m.getHouseholdErr
}

func setupRouter(h *handlers.GatewayHandler) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()

	// Add mock middleware for protected routes
	mockAuth := func(c *gin.Context) {
		c.Set("userID", uint(1))
		c.Next()
	}

	r.POST("/register", h.RegisterAccount)
	r.POST("/login", h.Login)

	protected := r.Group("/")
	protected.Use(mockAuth)
	{
		protected.POST("/customize", h.CustomizeAccount)
		protected.POST("/household", h.CreateHousehold)
		protected.POST("/household/:household_id/invite", h.InviteUser)
		protected.PUT("/household/:household_id/config", h.UpdateHouseholdConfig)
		protected.GET("/household/:household_id", h.GetHousehold)
	}

	return r
}

func TestRegisterAccount(t *testing.T) {
	mockClient := &mockHouseholdClient{
		createAccountRes: &pbHousehold.CreateAccountResponse{
			User: &pbHousehold.User{Id: 1, Email: "test@example.com"},
		},
	}
	handler := handlers.NewGatewayHandler(mockClient, nil, nil, nil, nil)
	r := setupRouter(handler)

	tests := []struct {
		name           string
		body           interface{}
		mockErr        error
		expectedStatus int
	}{
		{
			name: "Valid Request",
			body: map[string]string{
				"email":      "test@example.com",
				"password":   "password123",
				"first_name": "Test",
				"last_name":  "User",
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
			body: map[string]string{
				"email":    "test@example.com",
				"password": "password123",
			},
			mockErr:        status.Error(codes.AlreadyExists, "email already exists"),
			expectedStatus: http.StatusInternalServerError,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			mockClient.createAccountErr = tc.mockErr

			var bodyBytes []byte
			if str, ok := tc.body.(string); ok {
				bodyBytes = []byte(str)
			} else {
				bodyBytes, _ = json.Marshal(tc.body)
			}

			req, _ := http.NewRequest(http.MethodPost, "/register", bytes.NewBuffer(bodyBytes))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()

			r.ServeHTTP(w, req)

			if w.Code != tc.expectedStatus {
				t.Errorf("expected status %d, got %d", tc.expectedStatus, w.Code)
			}
		})
	}
}

func TestLogin(t *testing.T) {
	mockClient := &mockHouseholdClient{
		loginRes: &pbHousehold.LoginResponse{
			Token: "valid-token",
		},
	}
	handler := handlers.NewGatewayHandler(mockClient, nil, nil, nil, nil)
	r := setupRouter(handler)

	tests := []struct {
		name           string
		body           interface{}
		mockErr        error
		expectedStatus int
	}{
		{
			name: "Valid Request",
			body: map[string]string{
				"email":    "test@example.com",
				"password": "password123",
			},
			expectedStatus: http.StatusOK,
		},
		{
			name: "Invalid Credentials",
			body: map[string]string{
				"email":    "test@example.com",
				"password": "wrong",
			},
			mockErr:        status.Error(codes.Unauthenticated, "invalid credentials"),
			expectedStatus: http.StatusUnauthorized,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			mockClient.loginErr = tc.mockErr

			bodyBytes, _ := json.Marshal(tc.body)
			req, _ := http.NewRequest(http.MethodPost, "/login", bytes.NewBuffer(bodyBytes))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()

			r.ServeHTTP(w, req)

			if w.Code != tc.expectedStatus {
				t.Errorf("expected status %d, got %d", tc.expectedStatus, w.Code)
			}
		})
	}
}

func TestCustomizeAccount(t *testing.T) {
	mockClient := &mockHouseholdClient{
		customizeRes: &pbHousehold.CustomizeAccountResponse{
			User: &pbHousehold.User{Id: 1, Name: "Updated Name"},
		},
	}
	handler := handlers.NewGatewayHandler(mockClient, nil, nil, nil, nil)
	r := setupRouter(handler)

	tests := []struct {
		name           string
		body           interface{}
		mockErr        error
		expectedStatus int
	}{
		{
			name:           "Valid Request",
			body:           map[string]string{"name": "Updated Name", "phone": "123456"},
			expectedStatus: http.StatusOK,
		},
		{
			name:           "Invalid JSON",
			body:           "{invalid",
			expectedStatus: http.StatusBadRequest,
		},
		{
			name:           "gRPC Error",
			body:           map[string]string{"name": "Test"},
			mockErr:        status.Error(codes.NotFound, "user not found"),
			expectedStatus: http.StatusInternalServerError,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			mockClient.customizeErr = tc.mockErr
			var bodyBytes []byte
			if str, ok := tc.body.(string); ok {
				bodyBytes = []byte(str)
			} else {
				bodyBytes, _ = json.Marshal(tc.body)
			}
			req, _ := http.NewRequest(http.MethodPost, "/customize", bytes.NewBuffer(bodyBytes))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			if w.Code != tc.expectedStatus {
				t.Errorf("expected status %d, got %d", tc.expectedStatus, w.Code)
			}
		})
	}
}

func TestCreateHousehold(t *testing.T) {
	mockClient := &mockHouseholdClient{
		createHouseholdRes: &pbHousehold.CreateHouseholdResponse{
			Household: &pbHousehold.Household{Id: 1, Name: "My House"},
		},
	}
	handler := handlers.NewGatewayHandler(mockClient, nil, nil, nil, nil)
	r := setupRouter(handler)

	tests := []struct {
		name           string
		body           interface{}
		mockErr        error
		expectedStatus int
	}{
		{
			name:           "Valid Request",
			body:           map[string]interface{}{"name": "My House", "type": "university", "manage_chores": true},
			expectedStatus: http.StatusCreated,
		},
		{
			name:           "Invalid JSON",
			body:           "{bad",
			expectedStatus: http.StatusBadRequest,
		},
		{
			name:           "gRPC Error",
			body:           map[string]interface{}{"name": ""},
			mockErr:        status.Error(codes.InvalidArgument, "name required"),
			expectedStatus: http.StatusInternalServerError,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			mockClient.createHouseholdErr = tc.mockErr
			var bodyBytes []byte
			if str, ok := tc.body.(string); ok {
				bodyBytes = []byte(str)
			} else {
				bodyBytes, _ = json.Marshal(tc.body)
			}
			req, _ := http.NewRequest(http.MethodPost, "/household", bytes.NewBuffer(bodyBytes))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			if w.Code != tc.expectedStatus {
				t.Errorf("expected status %d, got %d", tc.expectedStatus, w.Code)
			}
		})
	}
}

func TestInviteUser(t *testing.T) {
	mockClient := &mockHouseholdClient{
		inviteUserRes: &pbHousehold.InviteUserResponse{Success: true, Message: "User added"},
	}
	handler := handlers.NewGatewayHandler(mockClient, nil, nil, nil, nil)
	r := setupRouter(handler)

	tests := []struct {
		name           string
		body           interface{}
		mockErr        error
		expectedStatus int
	}{
		{
			name:           "Valid Request",
			body:           map[string]string{"email_to_invite": "friend@example.com"},
			expectedStatus: http.StatusOK,
		},
		{
			name:           "User Not Found",
			body:           map[string]string{"email_to_invite": "nobody@example.com"},
			mockErr:        status.Error(codes.NotFound, "user not found"),
			expectedStatus: http.StatusInternalServerError,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			mockClient.inviteUserErr = tc.mockErr
			bodyBytes, _ := json.Marshal(tc.body)
			req, _ := http.NewRequest(http.MethodPost, "/household/1/invite", bytes.NewBuffer(bodyBytes))
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			if w.Code != tc.expectedStatus {
				t.Errorf("expected status %d, got %d", tc.expectedStatus, w.Code)
			}
		})
	}
}

func TestGetHousehold(t *testing.T) {
	mockClient := &mockHouseholdClient{
		getHouseholdRes: &pbHousehold.GetHouseholdResponse{
			Household: &pbHousehold.Household{Id: 1, Name: "My House"},
		},
	}
	handler := handlers.NewGatewayHandler(mockClient, nil, nil, nil, nil)
	r := setupRouter(handler)

	req, _ := http.NewRequest(http.MethodGet, "/household/1", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != http.StatusOK {
		t.Errorf("expected status 200, got %d", w.Code)
	}

	// Error case
	mockClient.getHouseholdErr = status.Error(codes.NotFound, "not found")
	req2, _ := http.NewRequest(http.MethodGet, "/household/999", nil)
	w2 := httptest.NewRecorder()
	r.ServeHTTP(w2, req2)
	if w2.Code != http.StatusInternalServerError {
		t.Errorf("expected status 500, got %d", w2.Code)
	}
}
