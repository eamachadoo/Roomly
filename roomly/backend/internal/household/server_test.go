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

// expectGetHousehold sets up the queries Repository.GetHousehold makes:
// 1) SELECT household, 2) SELECT users via join. ownerID controls the
// household.OwnerUserID column.
func expectGetHousehold(mock sqlmock.Sqlmock, householdID, ownerID uint, memberIDs ...uint) {
	mock.ExpectQuery(regexp.QuoteMeta(`SELECT * FROM "households" WHERE "households"."id" = $1 AND "households"."deleted_at" IS NULL ORDER BY "households"."id" LIMIT $2`)).
		WithArgs(householdID, 1).
		WillReturnRows(sqlmock.NewRows([]string{"id", "name", "owner_user_id"}).AddRow(householdID, "Test House", ownerID))
	// Preload users via join table
	mock.ExpectQuery(`SELECT \* FROM "household_users" WHERE`).
		WithArgs(householdID).
		WillReturnRows(func() *sqlmock.Rows {
			rows := sqlmock.NewRows([]string{"household_id", "user_id"})
			for _, uid := range memberIDs {
				rows.AddRow(householdID, uid)
			}
			return rows
		}())
	mock.ExpectQuery(`SELECT \* FROM "users" WHERE "users"."id" IN`).
		WillReturnRows(func() *sqlmock.Rows {
			rows := sqlmock.NewRows([]string{"id", "email", "name"})
			for _, uid := range memberIDs {
				rows.AddRow(uid, "u@x", "U")
			}
			return rows
		}())
}

func TestServerLeaveHousehold_OwnerCannotLeave(t *testing.T) {
	repo, mock, err := setupTestDB()
	if err != nil {
		t.Fatalf("setup: %v", err)
	}
	server := household.NewServer(repo)

	// User 1 is the owner of household 7.
	expectGetHousehold(mock, 7, 1, 1, 2, 3)

	_, err = server.LeaveHousehold(context.Background(), &pb.LeaveHouseholdRequest{
		HouseholdId: 7,
		UserId:      1, // the owner
	})
	if err == nil {
		t.Fatal("expected error when owner tries to leave, got nil")
	}
}

func TestServerLeaveHousehold_NonOwnerLeavesSuccessfully(t *testing.T) {
	repo, mock, err := setupTestDB()
	if err != nil {
		t.Fatalf("setup: %v", err)
	}
	server := household.NewServer(repo)

	// User 1 owns household 7; user 2 leaves.
	expectGetHousehold(mock, 7, 1, 1, 2, 3)
	// Expect the DELETE on household_users for (7, 2). GORM uses a plain Exec
	// (no transaction) for raw SQL statements.
	mock.ExpectExec(`DELETE FROM "household_users" WHERE`).
		WithArgs(7, 2).
		WillReturnResult(sqlmock.NewResult(0, 1))

	res, err := server.LeaveHousehold(context.Background(), &pb.LeaveHouseholdRequest{
		HouseholdId: 7,
		UserId:      2,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.Success {
		t.Error("expected success=true")
	}
}

func TestServerRemoveMember_OnlyOwnerCanRemove(t *testing.T) {
	repo, mock, err := setupTestDB()
	if err != nil {
		t.Fatalf("setup: %v", err)
	}
	server := household.NewServer(repo)

	// User 1 owns; user 2 is NOT the owner — should be rejected.
	expectGetHousehold(mock, 7, 1, 1, 2, 3)

	_, err = server.RemoveMember(context.Background(), &pb.RemoveMemberRequest{
		HouseholdId:  7,
		OwnerUserId:  2, // not the real owner
		TargetUserId: 3,
	})
	if err == nil {
		t.Fatal("expected error when non-owner tries to remove, got nil")
	}
}

func TestServerRemoveMember_OwnerCannotRemoveSelf(t *testing.T) {
	repo, mock, err := setupTestDB()
	if err != nil {
		t.Fatalf("setup: %v", err)
	}
	server := household.NewServer(repo)

	expectGetHousehold(mock, 7, 1, 1, 2, 3)

	_, err = server.RemoveMember(context.Background(), &pb.RemoveMemberRequest{
		HouseholdId:  7,
		OwnerUserId:  1,
		TargetUserId: 1, // owner removing themselves
	})
	if err == nil {
		t.Fatal("expected error when owner removes self, got nil")
	}
}
