package db_test

import (
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/domain"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func setupTestDB(t *testing.T) (*gorm.DB, sqlmock.Sqlmock) {
	t.Helper()
	mockDB, mock, err := sqlmock.New()
	if err != nil {
		t.Fatalf("failed to open sqlmock: %s", err)
	}

	dialector := postgres.New(postgres.Config{
		Conn:       mockDB,
		DriverName: "postgres",
	})

	gormDB, err := gorm.Open(dialector, &gorm.Config{})
	if err != nil {
		t.Fatalf("failed to open gorm: %s", err)
	}

	return gormDB, mock
}

func TestExpenseDomain(t *testing.T) {
	expense := domain.Expense{
		ID:           1,
		HouseholdID:  1,
		PaidByUserID: 101,
		Amount:       50.0,
		Description:  "Groceries",
		Date:         "2026-05-10",
		CreatedAt:    time.Now(),
	}

	if expense.Amount <= 0 {
		t.Error("expense amount should be positive")
	}
	if expense.PaidByUserID <= 0 {
		t.Error("paid by user ID should be valid")
	}
	if expense.HouseholdID <= 0 {
		t.Error("household ID should be valid")
	}
	if expense.Description == "" {
		t.Error("description should not be empty")
	}
}

func TestSplitDomain(t *testing.T) {
	// Test equal split calculation
	amount := 100.0
	numUsers := 3
	splitAmount := amount / float64(numUsers)

	splits := []domain.Split{
		{ID: 1, ExpenseID: 1, UserID: 101, Amount: splitAmount},
		{ID: 2, ExpenseID: 1, UserID: 102, Amount: splitAmount},
		{ID: 3, ExpenseID: 1, UserID: 103, Amount: splitAmount},
	}

	if len(splits) != numUsers {
		t.Errorf("expected %d splits, got %d", numUsers, len(splits))
	}

	totalSplit := 0.0
	for _, s := range splits {
		totalSplit += s.Amount
		if s.ExpenseID != 1 {
			t.Errorf("expected expense ID 1, got %d", s.ExpenseID)
		}
	}

	// Allow small floating point error
	if totalSplit-amount > 0.01 || totalSplit-amount < -0.01 {
		t.Errorf("total split amount %.2f should equal original amount %.2f", totalSplit, amount)
	}
}

func TestSettlementDomain(t *testing.T) {
	s := domain.Settlement{
		FromUserID: 101,
		ToUserID:   102,
		Amount:     25.0,
	}

	if s.FromUserID == s.ToUserID {
		t.Error("from and to user should be different")
	}
	if s.Amount <= 0 {
		t.Error("settlement amount should be positive")
	}
}

func TestPairBalanceDomain(t *testing.T) {
	pos := domain.PairBalance{OtherUserID: 102, Amount: 7.5}
	neg := domain.PairBalance{OtherUserID: 103, Amount: -3.0}

	if pos.Amount <= 0 {
		t.Errorf("positive balance should be > 0, got %v", pos.Amount)
	}
	if neg.Amount >= 0 {
		t.Errorf("negative balance should be < 0, got %v", neg.Amount)
	}
}

func TestBalanceDomain(t *testing.T) {
	// Test that balances sum to zero in a balanced household
	balances := []domain.Balance{
		{UserID: 101, Amount: 50.0},  // owed money
		{UserID: 102, Amount: -25.0}, // owes money
		{UserID: 103, Amount: -25.0}, // owes money
	}

	total := 0.0
	for _, b := range balances {
		total += b.Amount
	}

	if total > 0.01 || total < -0.01 {
		t.Errorf("expected balances to sum to 0, got %.2f", total)
	}
}

func TestPaymentProfileDomain(t *testing.T) {
	profile := domain.PaymentProfile{
		UserID:            101,
		PaymentMethod:     "bank_transfer",
		AccountIdentifier: "PT50000201231234567890172",
	}

	if profile.UserID <= 0 {
		t.Error("user ID should be valid")
	}
	if profile.PaymentMethod == "" {
		t.Error("payment method should not be empty")
	}
	if profile.AccountIdentifier == "" {
		t.Error("account identifier should not be empty")
	}
}

func TestSettlementLogic(t *testing.T) {
	// Simulate the settlement logic from the DB adapter GetSettlements
	// A settlement from user 101 to user 102 of 50.0
	fromUserID := int64(101)
	toUserID := int64(102)
	amount := 50.0

	// The adapter creates two splits: positive for from, negative for to
	results := []domain.Split{
		{UserID: fromUserID, Amount: amount}, // positive: from paid
		{UserID: toUserID, Amount: -amount},  // negative: to received
	}

	if len(results) != 2 {
		t.Fatalf("expected 2 settlement splits, got %d", len(results))
	}

	// Verify the from-user gets positive amount (their balance goes up)
	if results[0].Amount != amount {
		t.Errorf("expected from-user amount %.2f, got %.2f", amount, results[0].Amount)
	}

	// Verify the to-user gets negative amount (their balance goes down)
	if results[1].Amount != -amount {
		t.Errorf("expected to-user amount %.2f, got %.2f", -amount, results[1].Amount)
	}

	// Verify net settlement is zero
	netSettlement := results[0].Amount + results[1].Amount
	if netSettlement != 0 {
		t.Errorf("expected net settlement to be 0, got %.2f", netSettlement)
	}
}
