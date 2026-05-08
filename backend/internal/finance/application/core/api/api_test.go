package api_test

import (
	"testing"

	"github.com/roomly/backend/internal/finance/application/core/api"
	"github.com/roomly/backend/internal/finance/application/core/domain"
)

type mockDBPort struct {
	loggedExpense *domain.Expense
	loggedSplits  []domain.Split
}

func (m *mockDBPort) LogExpense(expense *domain.Expense, splits []domain.Split) (*domain.Expense, error) {
	m.loggedExpense = expense
	m.loggedSplits = splits
	return expense, nil
}
func (m *mockDBPort) GetHouseholdExpenses(householdID int64) ([]domain.Expense, error) {
	return nil, nil
}
func (m *mockDBPort) GetExpenseSplits(expenseID int64) ([]domain.Split, error)      { return nil, nil }
func (m *mockDBPort) AddPaymentMethod(profile *domain.PaymentProfile) error         { return nil }
func (m *mockDBPort) GetPaymentMethod(userID int64) (*domain.PaymentProfile, error) { return nil, nil }
func (m *mockDBPort) GetHouseholdSplits(householdID int64) ([]domain.Split, error)  { return nil, nil }
func (m *mockDBPort) RecordSettlement(householdID int64, fromUserID int64, toUserID int64, amount float64) error {
	return nil
}
func (m *mockDBPort) GetSettlements(householdID int64) ([]domain.Split, error) { return nil, nil }

func TestLogExpense(t *testing.T) {
	db := &mockDBPort{}
	app := api.NewApplication(db)

	expense := &domain.Expense{
		HouseholdID:  1,
		PaidByUserID: 101,
		Amount:       33.33,
		Description:  "Groceries",
	}

	splitAmong := []int64{101, 102, 103}

	_, err := app.LogExpense(expense, splitAmong)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}

	if db.loggedExpense.Amount != 33.33 {
		t.Errorf("expected expense amount 33.33, got %f", db.loggedExpense.Amount)
	}

	if len(db.loggedSplits) != 3 {
		t.Fatalf("expected 3 splits, got %d", len(db.loggedSplits))
	}

	// 33.33 / 3 = 11.11
	for _, split := range db.loggedSplits {
		if split.Amount != 11.11 {
			t.Errorf("expected split amount 11.11, got %f", split.Amount)
		}
	}
}
