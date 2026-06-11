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

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT * FROM "users" WHERE phone IN ($1,$2,$3,$4) AND "users"."deleted_at" IS NULL ORDER BY id ASC`)).
		WithArgs("+351123456789", "351123456789", "00351123456789", "123456789").
		WillReturnRows(sqlmock.NewRows([]string{"id", "email", "password", "name", "phone"}))
	mock.ExpectBegin()
	mock.ExpectQuery(regexp.QuoteMeta(`INSERT INTO "users"`)).
		WithArgs(
			"john@example.com", // email
			sqlmock.AnyArg(),   // password (bcrypt hash)
			"",                 // name
			"+351123456789",    // normalized phone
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
	if res.User.Phone != "+351123456789" {
		t.Errorf("expected normalized phone +351123456789, got %s", res.User.Phone)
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

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT * FROM "users" WHERE email = $1 AND "users"."deleted_at" IS NULL ORDER BY id ASC`)).
		WithArgs("john@example.com").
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

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT * FROM "users" WHERE email = $1 AND "users"."deleted_at" IS NULL ORDER BY id ASC`)).
		WithArgs("john@example.com").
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

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT * FROM "users" WHERE email = $1 AND "users"."deleted_at" IS NULL ORDER BY id ASC`)).
		WithArgs("nonexistent@example.com").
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

func TestServerLogin_DuplicateLegacyPhoneUsesMatchingPassword(t *testing.T) {
	repo, mock, err := setupTestDB()
	if err != nil {
		t.Fatalf("failed to set up test DB: %s", err)
	}

	server := household.NewServer(repo)
	firstPassword, _ := bcrypt.GenerateFromPassword([]byte("first-password"), bcrypt.DefaultCost)
	secondPassword, _ := bcrypt.GenerateFromPassword([]byte("second-password"), bcrypt.DefaultCost)

	rows := sqlmock.NewRows([]string{"id", "email", "password", "name", "phone"}).
		AddRow(1, "first@example.com", string(firstPassword), "First", "912345678").
		AddRow(2, "second@example.com", string(secondPassword), "Second", "+351912345678")

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT * FROM "users" WHERE phone IN ($1,$2,$3,$4) AND "users"."deleted_at" IS NULL ORDER BY id ASC`)).
		WithArgs("+351912345678", "351912345678", "00351912345678", "912345678").
		WillReturnRows(rows)

	res, err := server.Login(context.Background(), &pb.LoginRequest{
		Email:    "+351912345678",
		Password: "second-password",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.User.Email != "second@example.com" {
		t.Fatalf("expected second duplicate account, got %s", res.User.Email)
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
