package api_test

import (
	"testing"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/api"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/domain"
)

type mockDBPort struct {
	loggedExpense *domain.Expense
	loggedSplits  []domain.Split

	// Configurable return values for balance/debt tests
	expenses    []domain.Expense
	splits      []domain.Split
	settlements []domain.Split
}

func (m *mockDBPort) LogExpense(expense *domain.Expense, splits []domain.Split) (*domain.Expense, error) {
	m.loggedExpense = expense
	m.loggedSplits = splits
	return expense, nil
}
func (m *mockDBPort) GetHouseholdExpenses(householdID int64) ([]domain.Expense, error) {
	return m.expenses, nil
}
func (m *mockDBPort) GetExpenseSplits(expenseID int64) ([]domain.Split, error)      { return nil, nil }
func (m *mockDBPort) AddPaymentMethod(profile *domain.PaymentProfile) error         { return nil }
func (m *mockDBPort) GetPaymentMethod(userID int64) (*domain.PaymentProfile, error) { return nil, nil }
func (m *mockDBPort) GetHouseholdSplits(householdID int64) ([]domain.Split, error) {
	return m.splits, nil
}
func (m *mockDBPort) RecordSettlement(householdID int64, fromUserID int64, toUserID int64, amount float64) error {
	return nil
}
func (m *mockDBPort) GetSettlements(householdID int64) ([]domain.Split, error) {
	return m.settlements, nil
}

// === LogExpense Tests ===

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

func TestLogExpense_Validation(t *testing.T) {
	db := &mockDBPort{}
	app := api.NewApplication(db)

	tests := []struct {
		name    string
		expense domain.Expense
		splits  []int64
		wantErr bool
	}{
		{
			name:    "Invalid Payer ID",
			expense: domain.Expense{Amount: 10.0, PaidByUserID: 0},
			splits:  []int64{101},
			wantErr: true,
		},
		{
			name:    "Zero Amount",
			expense: domain.Expense{Amount: 0, PaidByUserID: 101},
			splits:  []int64{101},
			wantErr: true,
		},
		{
			name:    "Negative Amount",
			expense: domain.Expense{Amount: -5.0, PaidByUserID: 101},
			splits:  []int64{101},
			wantErr: true,
		},
		{
			name:    "Empty Splits",
			expense: domain.Expense{Amount: 10.0, PaidByUserID: 101},
			splits:  []int64{},
			wantErr: true,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := app.LogExpense(&tt.expense, tt.splits)
			if (err != nil) != tt.wantErr {
				t.Errorf("LogExpense() error = %v, wantErr %v", err, tt.wantErr)
			}
		})
	}
}

// === SettleDebt Tests ===

func TestSettleDebt_Validation(t *testing.T) {
	db := &mockDBPort{}
	app := api.NewApplication(db)

	err := app.SettleDebt(1, 101, 101, 50.0) // self
	if err == nil {
		t.Error("expected error for settling debt with self")
	}

	err = app.SettleDebt(1, 101, 102, -10.0) // negative
	if err == nil {
		t.Error("expected error for negative settlement amount")
	}

	err = app.SettleDebt(1, 101, 102, 50.0) // valid
	if err != nil {
		t.Errorf("unexpected error for valid settlement: %v", err)
	}
}

// === GetHouseholdBalance Tests ===

func TestGetHouseholdBalance_Simple(t *testing.T) {
	// User 101 pays 100, split among 101 and 102
	db := &mockDBPort{
		expenses: []domain.Expense{
			{ID: 1, HouseholdID: 1, PaidByUserID: 101, Amount: 100.0},
		},
		splits: []domain.Split{
			{ExpenseID: 1, UserID: 101, Amount: 50.0},
			{ExpenseID: 1, UserID: 102, Amount: 50.0},
		},
		settlements: []domain.Split{},
	}

	app := api.NewApplication(db)

	balances, err := app.GetHouseholdBalance(1)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	balanceMap := make(map[int64]float64)
	for _, b := range balances {
		balanceMap[b.UserID] = b.Amount
	}

	// User 101: paid 100, owes 50 => net +50
	// User 102: paid 0, owes 50 => net -50
	if balanceMap[101] != 50.0 {
		t.Errorf("expected user 101 balance 50.0, got %f", balanceMap[101])
	}
	if balanceMap[102] != -50.0 {
		t.Errorf("expected user 102 balance -50.0, got %f", balanceMap[102])
	}
}

func TestGetHouseholdBalance_WithSettlements(t *testing.T) {
	// User 101 paid 100, split with 102. Then 102 settles 50 to 101.
	db := &mockDBPort{
		expenses: []domain.Expense{
			{ID: 1, HouseholdID: 1, PaidByUserID: 101, Amount: 100.0},
		},
		splits: []domain.Split{
			{ExpenseID: 1, UserID: 101, Amount: 50.0},
			{ExpenseID: 1, UserID: 102, Amount: 50.0},
		},
		settlements: []domain.Split{
			{UserID: 102, Amount: 50.0},  // 102 paid (balance goes up)
			{UserID: 101, Amount: -50.0}, // 101 received (balance goes down)
		},
	}

	app := api.NewApplication(db)

	balances, err := app.GetHouseholdBalance(1)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	balanceMap := make(map[int64]float64)
	for _, b := range balances {
		balanceMap[b.UserID] = b.Amount
	}

	// After settlement, both should be at 0
	if balanceMap[101] != 0.0 {
		t.Errorf("expected user 101 balance 0.0 after settlement, got %f", balanceMap[101])
	}
	if balanceMap[102] != 0.0 {
		t.Errorf("expected user 102 balance 0.0 after settlement, got %f", balanceMap[102])
	}
}

func TestGetHouseholdBalance_MultipleExpenses(t *testing.T) {
	// Two expenses: 101 pays 60, 102 pays 40. Split equally among both.
	db := &mockDBPort{
		expenses: []domain.Expense{
			{ID: 1, HouseholdID: 1, PaidByUserID: 101, Amount: 60.0},
			{ID: 2, HouseholdID: 1, PaidByUserID: 102, Amount: 40.0},
		},
		splits: []domain.Split{
			{ExpenseID: 1, UserID: 101, Amount: 30.0},
			{ExpenseID: 1, UserID: 102, Amount: 30.0},
			{ExpenseID: 2, UserID: 101, Amount: 20.0},
			{ExpenseID: 2, UserID: 102, Amount: 20.0},
		},
		settlements: []domain.Split{},
	}

	app := api.NewApplication(db)

	balances, err := app.GetHouseholdBalance(1)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	balanceMap := make(map[int64]float64)
	for _, b := range balances {
		balanceMap[b.UserID] = b.Amount
	}

	// 101: paid 60, owes 50 => +10
	// 102: paid 40, owes 50 => -10
	if balanceMap[101] != 10.0 {
		t.Errorf("expected user 101 balance 10.0, got %f", balanceMap[101])
	}
	if balanceMap[102] != -10.0 {
		t.Errorf("expected user 102 balance -10.0, got %f", balanceMap[102])
	}
}

func TestGetHouseholdBalance_NoExpenses(t *testing.T) {
	db := &mockDBPort{
		expenses:    []domain.Expense{},
		splits:      []domain.Split{},
		settlements: []domain.Split{},
	}

	app := api.NewApplication(db)

	balances, err := app.GetHouseholdBalance(1)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(balances) != 0 {
		t.Errorf("expected 0 balances for empty household, got %d", len(balances))
	}
}

// === GetUserDebts Tests ===

func TestGetUserDebts_Simple(t *testing.T) {
	// 101 paid 100, split with 102
	db := &mockDBPort{
		expenses: []domain.Expense{
			{ID: 1, HouseholdID: 1, PaidByUserID: 101, Amount: 100.0},
		},
		splits: []domain.Split{
			{ExpenseID: 1, UserID: 101, Amount: 50.0},
			{ExpenseID: 1, UserID: 102, Amount: 50.0},
		},
		settlements: []domain.Split{},
	}

	app := api.NewApplication(db)

	// User 102 should owe 101
	debts, err := app.GetUserDebts(1, 102)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(debts) != 1 {
		t.Fatalf("expected 1 debt, got %d", len(debts))
	}
	if debts[0].FromUserID != 102 || debts[0].ToUserID != 101 {
		t.Errorf("expected debt from 102 to 101, got from %d to %d", debts[0].FromUserID, debts[0].ToUserID)
	}
	if debts[0].Amount != 50.0 {
		t.Errorf("expected debt amount 50.0, got %f", debts[0].Amount)
	}
}

func TestGetUserDebts_NoDebts(t *testing.T) {
	// Balanced household — no one owes anything
	db := &mockDBPort{
		expenses:    []domain.Expense{},
		splits:      []domain.Split{},
		settlements: []domain.Split{},
	}

	app := api.NewApplication(db)

	debts, err := app.GetUserDebts(1, 101)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(debts) != 0 {
		t.Errorf("expected 0 debts, got %d", len(debts))
	}
}

func TestGetUserDebts_ThreeUsers(t *testing.T) {
	// 101 paid 90, split among 101, 102, 103
	db := &mockDBPort{
		expenses: []domain.Expense{
			{ID: 1, HouseholdID: 1, PaidByUserID: 101, Amount: 90.0},
		},
		splits: []domain.Split{
			{ExpenseID: 1, UserID: 101, Amount: 30.0},
			{ExpenseID: 1, UserID: 102, Amount: 30.0},
			{ExpenseID: 1, UserID: 103, Amount: 30.0},
		},
		settlements: []domain.Split{},
	}

	app := api.NewApplication(db)

	// User 102 owes
	debts, err := app.GetUserDebts(1, 102)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(debts) != 1 {
		t.Fatalf("expected 1 debt for user 102, got %d", len(debts))
	}
	if debts[0].Amount != 30.0 {
		t.Errorf("expected debt 30.0, got %f", debts[0].Amount)
	}
}

func TestAddPaymentMethod(t *testing.T) {
	db := &mockDBPort{}
	app := api.NewApplication(db)

	err := app.AddPaymentMethod(&domain.PaymentProfile{
		UserID:            101,
		PaymentMethod:     "bank_transfer",
		AccountIdentifier: "PT50000201231234567890172",
	})
	if err != nil {
		t.Errorf("unexpected error: %v", err)
	}
}
