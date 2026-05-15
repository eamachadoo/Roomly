package auth_test

import (
	"testing"
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/pkg/auth"
	"github.com/golang-jwt/jwt/v5"
)

func TestGenerateJWT(t *testing.T) {
	token, err := auth.GenerateJWT(1, "test@example.com")
	if err != nil {
		t.Fatalf("unexpected error generating JWT: %v", err)
	}
	if token == "" {
		t.Fatal("expected non-empty token")
	}
}

func TestGenerateJWT_DifferentUsers(t *testing.T) {
	token1, _ := auth.GenerateJWT(1, "user1@example.com")
	token2, _ := auth.GenerateJWT(2, "user2@example.com")

	if token1 == token2 {
		t.Error("expected different tokens for different users")
	}
}

func TestValidateJWT_Valid(t *testing.T) {
	token, _ := auth.GenerateJWT(42, "test@example.com")

	claims, err := auth.ValidateJWT(token)
	if err != nil {
		t.Fatalf("unexpected error validating JWT: %v", err)
	}
	if claims.UserID != 42 {
		t.Errorf("expected UserID 42, got %d", claims.UserID)
	}
	if claims.Email != "test@example.com" {
		t.Errorf("expected email test@example.com, got %s", claims.Email)
	}
}

func TestValidateJWT_Expired(t *testing.T) {
	claims := &auth.JWTClaim{
		UserID: 1,
		Email:  "expired@example.com",
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(-1 * time.Hour)),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signedToken, _ := token.SignedString(auth.JwtSecret)

	_, err := auth.ValidateJWT(signedToken)
	if err == nil {
		t.Fatal("expected error for expired token, got nil")
	}
}

func TestValidateJWT_InvalidSignature(t *testing.T) {
	claims := &auth.JWTClaim{
		UserID: 1,
		Email:  "test@example.com",
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(24 * time.Hour)),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signedToken, _ := token.SignedString([]byte("wrong-secret-key"))

	_, err := auth.ValidateJWT(signedToken)
	if err == nil {
		t.Fatal("expected error for invalid signature, got nil")
	}
}

func TestValidateJWT_Malformed(t *testing.T) {
	_, err := auth.ValidateJWT("not-a-valid-jwt")
	if err == nil {
		t.Fatal("expected error for malformed token, got nil")
	}
}

func TestValidateJWT_EmptyString(t *testing.T) {
	_, err := auth.ValidateJWT("")
	if err == nil {
		t.Fatal("expected error for empty token, got nil")
	}
}

func TestGenerateJWT_ZeroUserID(t *testing.T) {
	token, err := auth.GenerateJWT(0, "zero@example.com")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	claims, err := auth.ValidateJWT(token)
	if err != nil {
		t.Fatalf("unexpected error validating: %v", err)
	}
	if claims.UserID != 0 {
		t.Errorf("expected UserID 0, got %d", claims.UserID)
	}
}
