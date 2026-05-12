package middleware_test

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/gateway/middleware"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/pkg/auth"
	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
)

func TestAuthRequired(t *testing.T) {
	gin.SetMode(gin.TestMode)

	// Helper to create a router with our middleware
	setupRouter := func() *gin.Engine {
		r := gin.New()
		r.Use(middleware.AuthRequired())
		r.GET("/protected", func(c *gin.Context) {
			userID, _ := c.Get("userID")
			email, _ := c.Get("email")
			c.JSON(http.StatusOK, gin.H{
				"userID": userID,
				"email":  email,
			})
		})
		return r
	}

	validToken, _ := auth.GenerateJWT(1, "test@example.com")

	// Generate an expired token
	expiredClaims := &auth.JWTClaim{
		UserID: 2,
		Email:  "expired@example.com",
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(-24 * time.Hour)),
		},
	}
	expiredTokenRaw := jwt.NewWithClaims(jwt.SigningMethodHS256, expiredClaims)
	expiredToken, _ := expiredTokenRaw.SignedString(auth.JwtSecret)

	tests := []struct {
		name           string
		authHeader     string
		expectedStatus int
		expectedBody   string
	}{
		{
			name:           "Valid Token",
			authHeader:     "Bearer " + validToken,
			expectedStatus: http.StatusOK,
			expectedBody:   `{"email":"test@example.com","userID":1}`,
		},
		{
			name:           "Missing Authorization Header",
			authHeader:     "",
			expectedStatus: http.StatusUnauthorized,
			expectedBody:   `{"error":"Authorization header is required"}`,
		},
		{
			name:           "Invalid Format (No Bearer)",
			authHeader:     "Token " + validToken,
			expectedStatus: http.StatusUnauthorized,
			expectedBody:   `{"error":"Invalid authorization header format"}`,
		},
		{
			name:           "Malformed Token",
			authHeader:     "Bearer invalid-token.abcd.efgh",
			expectedStatus: http.StatusUnauthorized,
			expectedBody:   `{"error":"token is malformed: could not base64 decode header: illegal base64 data at input byte 12"}`,
		},
		{
			name:           "Expired Token",
			authHeader:     "Bearer " + expiredToken,
			expectedStatus: http.StatusUnauthorized,
			expectedBody:   `{"error":"token has invalid claims: token is expired"}`,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			router := setupRouter()
			req, _ := http.NewRequest(http.MethodGet, "/protected", nil)
			if tc.authHeader != "" {
				req.Header.Set("Authorization", tc.authHeader)
			}
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)

			if w.Code != tc.expectedStatus {
				t.Errorf("Expected status %d, got %d", tc.expectedStatus, w.Code)
			}
			if w.Body.String() != tc.expectedBody {
				t.Errorf("Expected body %s, got %s", tc.expectedBody, w.Body.String())
			}
		})
	}
}
