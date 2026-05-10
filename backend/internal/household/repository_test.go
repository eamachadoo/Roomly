package household_test

import (
	"regexp"
	"testing"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/roomly/backend/internal/household"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func setupTestDB() (*household.Repository, sqlmock.Sqlmock, error) {
	db, mock, err := sqlmock.New()
	if err != nil {
		return nil, nil, err
	}

	dialector := postgres.New(postgres.Config{
		Conn:       db,
		DriverName: "postgres",
	})

	gormDB, err := gorm.Open(dialector, &gorm.Config{})
	if err != nil {
		return nil, nil, err
	}

	repo := household.NewRepositoryWithDB(gormDB)
	return repo, mock, nil
}

func TestCreateUser(t *testing.T) {
	repo, mock, err := setupTestDB()
	if err != nil {
		t.Fatalf("failed to set up test DB: %s", err)
	}

	// Column order: email, password, name, phone, icon_color, created_at, updated_at, deleted_at
	mock.ExpectBegin()
	mock.ExpectQuery(regexp.QuoteMeta(`INSERT INTO "users"`)).
		WithArgs(
			"test@example.com",  // email
			sqlmock.AnyArg(),    // password (bcrypt hash)
			"Test User",         // name
			"",                  // phone
			"",                  // icon_color
			sqlmock.AnyArg(),    // created_at
			sqlmock.AnyArg(),    // updated_at
			sqlmock.AnyArg(),    // deleted_at
		).
		WillReturnRows(sqlmock.NewRows([]string{"id"}).AddRow(1))
	mock.ExpectCommit()

	user, err := repo.CreateUser("test@example.com", "password123", "Test User")
	if err != nil {
		t.Fatalf("error was not expected while creating user: %s", err)
	}
	if user.Email != "test@example.com" {
		t.Errorf("expected email to be test@example.com, got %s", user.Email)
	}
	if user.Name != "Test User" {
		t.Errorf("expected name to be Test User, got %s", user.Name)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Errorf("there were unfulfilled expectations: %s", err)
	}
}

func TestGetUserByEmail(t *testing.T) {
	repo, mock, err := setupTestDB()
	if err != nil {
		t.Fatalf("failed to set up test DB: %s", err)
	}

	rows := sqlmock.NewRows([]string{"id", "email", "name"}).
		AddRow(1, "test@example.com", "Test User")

	mock.ExpectQuery(regexp.QuoteMeta(`SELECT * FROM "users" WHERE email = $1`)).
		WithArgs("test@example.com", 1).
		WillReturnRows(rows)

	user, err := repo.GetUserByEmail("test@example.com")
	if err != nil {
		t.Fatalf("error was not expected while getting user: %s", err)
	}
	if user.Email != "test@example.com" {
		t.Errorf("expected email to be test@example.com, got %s", user.Email)
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Errorf("there were unfulfilled expectations: %s", err)
	}
}

func TestGetUserByEmail_NotFound(t *testing.T) {
	repo, mock, err := setupTestDB()
	if err != nil {
		t.Fatalf("failed to set up test DB: %s", err)
	}

	// Return empty result set
	mock.ExpectQuery(regexp.QuoteMeta(`SELECT * FROM "users" WHERE email = $1`)).
		WithArgs("nonexistent@example.com", 1).
		WillReturnRows(sqlmock.NewRows([]string{"id", "email", "name"}))

	_, err = repo.GetUserByEmail("nonexistent@example.com")
	if err == nil {
		t.Fatal("expected error for non-existent user, got nil")
	}

	if err := mock.ExpectationsWereMet(); err != nil {
		t.Errorf("there were unfulfilled expectations: %s", err)
	}
}
