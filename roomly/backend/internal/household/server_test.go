package household_test

import (
	"context"
	"regexp"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/household"
	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/household/v1"
	"golang.org/x/crypto/bcrypt"
)

func TestServerCreateAccount(t *testing.T) {
	repo, mock, err := setupTestDB()
	if err != nil {
		t.Fatalf("failed to set up test DB: %s", err)
	}

	server := household.NewServer(repo)

	mock.ExpectBegin()
	mock.ExpectQuery(regexp.QuoteMeta(`INSERT INTO "users"`)).
		WithArgs(
			"john@example.com", // email
			sqlmock.AnyArg(),   // password (bcrypt hash)
			"",                 // name
			"123456789",        // phone
			sqlmock.AnyArg(),   // created_at
			sqlmock.AnyArg(),   // updated_at
			sqlmock.AnyArg(),   // deleted_at
		).
		WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(1))
	mock.ExpectCommit()

	req := &pb.CreateAccountRequest{
		Email:    "john@example.com",
		Password: "securepass",
		Phone:    "123456789",
	}

	res, err := server.CreateAccount(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if res.User.Email != "john@example.com" {
		t.Errorf("expected email john@example.com, got %s", res.User.Email)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Errorf("unfulfilled expectations: %s", err)
	}
}

func TestServerLogin(t *testing.T) {
	repo, mock, err := setupTestDB()
	if err != nil {
		t.Fatalf("failed to set up test DB: %s", err)
	}

	server := household.NewServer(repo)

	hashedPassword, _ := bcrypt.GenerateFromPassword([]byte("securepass"), bcrypt.DefaultCost)

	rows := sqlmock.NewRows([]string{"id", "email", "password", "name"}).
		AddRow(1, "john@example.com", string(hashedPassword), "John Doe")

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT * FROM "users" WHERE (email = $1 OR phone = $2) AND "users"."deleted_at" IS NULL ORDER BY "users"."id" LIMIT $3`)).
		WithArgs("john@example.com", "john@example.com", 1).
		WillReturnRows(rows)

	req := &pb.LoginRequest{
		Email:    "john@example.com",
		Password: "securepass",
	}

	res, err := server.Login(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if res.Token == "" {
		t.Errorf("expected token to be generated")
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Errorf("unfulfilled expectations: %s", err)
	}
}

func TestServerLogin_InvalidPassword(t *testing.T) {
	repo, mock, err := setupTestDB()
	if err != nil {
		t.Fatalf("failed to set up test DB: %s", err)
	}

	server := household.NewServer(repo)

	hashedPassword, _ := bcrypt.GenerateFromPassword([]byte("securepass"), bcrypt.DefaultCost)

	rows := sqlmock.NewRows([]string{"id", "email", "password", "name"}).
		AddRow(1, "john@example.com", string(hashedPassword), "John Doe")

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT * FROM "users" WHERE (email = $1 OR phone = $2) AND "users"."deleted_at" IS NULL ORDER BY "users"."id" LIMIT $3`)).
		WithArgs("john@example.com", "john@example.com", 1).
		WillReturnRows(rows)

	req := &pb.LoginRequest{
		Email:    "john@example.com",
		Password: "wrongpassword",
	}

	_, err = server.Login(context.Background(), req)
	if err == nil {
		t.Fatal("expected error for invalid password, got nil")
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Errorf("unfulfilled expectations: %s", err)
	}
}

func TestServerLogin_UserNotFound(t *testing.T) {
	repo, mock, err := setupTestDB()
	if err != nil {
		t.Fatalf("failed to set up test DB: %s", err)
	}

	server := household.NewServer(repo)

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT * FROM "users" WHERE (email = $1 OR phone = $2) AND "users"."deleted_at" IS NULL ORDER BY "users"."id" LIMIT $3`)).
		WithArgs("nonexistent@example.com", "nonexistent@example.com", 1).
		WillReturnRows(sqlmock.NewRows([]string{"id", "email", "password", "name"}))

	req := &pb.LoginRequest{
		Email:    "nonexistent@example.com",
		Password: "password",
	}

	_, err = server.Login(context.Background(), req)
	if err == nil {
		t.Fatal("expected error for non-existent user, got nil")
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Errorf("unfulfilled expectations: %s", err)
	}
}
