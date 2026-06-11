package api_test

import (
	"errors"
	"math"
	"testing"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/api"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/domain"
)

type mockDBPort struct {
	loggedExpense *domain.Expense
	loggedSplits  []domain.Split
	deletedID     int64
	recorded      []domain.Settlement
	rentStatus    *domain.RentStatus

	// Configurable return values for balance/debt tests
	expenses             []domain.Expense
	splits               []domain.Split
	settlements          []domain.Split      // legacy aplained form (signed)
	householdSettlements []domain.Settlement // directed form
}

func (m *mockDBPort) LogExpense(expense *domain.Expense, splits []domain.Split) (*domain.Expense, error) {
	m.loggedExpense = expense
	m.loggedSplits = splits
	return expense, nil
}
func (m *mockDBPort) GetHouseholdExpenses(householdID int64) ([]domain.Expense, error) {
	return m.expenses, nil
}
func (m *mockDBPort) GetExpense(householdID int64, expenseID int64) (*domain.Expense, error) {
	for _, expense := range m.expenses {
		if expense.HouseholdID == householdID && expense.ID == expenseID {
			copy := expense
			return &copy, nil
		}
	}
	return nil, errors.New("expense not found")
}
func (m *mockDBPort) GetExpenseSplits(expenseID int64) ([]domain.Split, error) {
	var result []domain.Split
	for _, split := range m.splits {
		if split.ExpenseID == expenseID {
			result = append(result, split)
		}
	}
	return result, nil
}
func (m *mockDBPort) DeleteExpense(expenseID int64) error {
	m.deletedID = expenseID
	return nil
}
func (m *mockDBPort) AddPaymentMethod(profile *domain.PaymentProfile) error         { return nil }
func (m *mockDBPort) GetPaymentMethod(userID int64) (*domain.PaymentProfile, error) { return nil, nil }
func (m *mockDBPort) GetHouseholdSplits(householdID int64) ([]domain.Split, error) {
	return m.splits, nil
}
func (m *mockDBPort) RecordSettlement(householdID int64, fromUserID int64, toUserID int64, amount float64, expenseID int64) error {
	m.recorded = append(m.recorded, domain.Settlement{
		FromUserID: fromUserID,
		ToUserID:   toUserID,
		Amount:     amount,
		ExpenseID:  expenseID,
	})
	return nil
}
func (m *mockDBPort) GetSettlements(householdID int64) ([]domain.Split, error) {
	return m.settlements, nil
}
func (m *mockDBPort) GetHouseholdSettlements(householdID int64) ([]domain.Settlement, error) {
	return append(m.householdSettlements, m.recorded...), nil
}
func (m *mockDBPort) GetRentStatus(householdID int64, userID int64, period string) (*domain.RentStatus, error) {
	if m.rentStatus != nil {
		copy := *m.rentStatus
		return &copy, nil
	}
	return &domain.RentStatus{HouseholdID: householdID, DueDay: 1, Period: period}, nil
}
func (m *mockDBPort) SetRentConfig(householdID int64, amount float64, dueDay int32, period string) (*domain.RentStatus, error) {
	m.rentStatus = &domain.RentStatus{
		HouseholdID: householdID,
		Amount:      amount,
		DueDay:      dueDay,
		Period:      period,
	}
	return m.rentStatus, nil
}
func (m *mockDBPort) MarkRentPaid(householdID int64, userID int64, period string) error {
	if m.rentStatus != nil {
		m.rentStatus.Paid = true
	}
	return nil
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

func TestLogExpenseDistributesRoundingRemainder(t *testing.T) {
	db := &mockDBPort{}
	app := api.NewApplication(db)

	_, err := app.LogExpense(&domain.Expense{
		HouseholdID:  1,
		PaidByUserID: 101,
		Amount:       10,
		Description:  "Cleaning supplies",
	}, []int64{101, 102, 103})
	if err != nil {
		t.Fatalf("LogExpense returned error: %v", err)
	}

	total := 0.0
	for _, split := range db.loggedSplits {
		total += split.Amount
	}
	if math.Round(total*100)/100 != 10 {
		t.Fatalf("split total = %.2f, want 10.00", total)
	}
	if db.loggedSplits[0].Amount != 3.34 {
		t.Fatalf("first split = %.2f, want 3.34", db.loggedSplits[0].Amount)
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

// === GetPairwiseBalances Tests ===

func TestGetPairwiseBalances_OneOtherUserOwesMe(t *testing.T) {
	// I (101) paid 100, split 50/50 with 102. → 102 owes me 50.
	db := &mockDBPort{
		expenses: []domain.Expense{
			{ID: 1, HouseholdID: 1, PaidByUserID: 101, Amount: 100.0},
		},
		splits: []domain.Split{
			{ExpenseID: 1, UserID: 101, Amount: 50.0},
			{ExpenseID: 1, UserID: 102, Amount: 50.0},
		},
	}
	app := api.NewApplication(db)

	balances, err := app.GetPairwiseBalances(1, 101)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(balances) != 1 {
		t.Fatalf("expected 1 pair balance, got %d", len(balances))
	}
	if balances[0].OtherUserID != 102 {
		t.Errorf("expected other user 102, got %d", balances[0].OtherUserID)
	}
	if balances[0].Amount != 50.0 {
		t.Errorf("expected 102 to owe me 50, got %f", balances[0].Amount)
	}
}

func TestGetPairwiseBalances_IOweTheOther(t *testing.T) {
	// 102 paid 80, split 40/40 with me (101). → I owe 102 40.
	db := &mockDBPort{
		expenses: []domain.Expense{
			{ID: 1, HouseholdID: 1, PaidByUserID: 102, Amount: 80.0},
		},
		splits: []domain.Split{
			{ExpenseID: 1, UserID: 101, Amount: 40.0},
			{ExpenseID: 1, UserID: 102, Amount: 40.0},
		},
	}
	app := api.NewApplication(db)

	balances, err := app.GetPairwiseBalances(1, 101)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(balances) != 1 || balances[0].OtherUserID != 102 || balances[0].Amount != -40.0 {
		t.Errorf("expected one balance of -40 to user 102, got %+v", balances)
	}
}

func TestGetPairwiseBalances_MutualOffset(t *testing.T) {
	// I (101) paid 60, split 30/30 with 102.  → 102 owes me 30.
	// 102 paid 50, split 25/25 with me.       → I owe 102 25.
	// Net: 102 owes me 5.
	db := &mockDBPort{
		expenses: []domain.Expense{
			{ID: 1, HouseholdID: 1, PaidByUserID: 101, Amount: 60.0},
			{ID: 2, HouseholdID: 1, PaidByUserID: 102, Amount: 50.0},
		},
		splits: []domain.Split{
			{ExpenseID: 1, UserID: 101, Amount: 30.0},
			{ExpenseID: 1, UserID: 102, Amount: 30.0},
			{ExpenseID: 2, UserID: 101, Amount: 25.0},
			{ExpenseID: 2, UserID: 102, Amount: 25.0},
		},
	}
	app := api.NewApplication(db)

	balances, err := app.GetPairwiseBalances(1, 101)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(balances) != 1 || balances[0].OtherUserID != 102 || balances[0].Amount != 5.0 {
		t.Errorf("expected net 5 owed by 102, got %+v", balances)
	}
}

func TestGetPairwiseBalances_IgnoresExpensesIamNotPartOf(t *testing.T) {
	// 102 paid 90, split 30/30/30 among 102, 103, 104. I (101) am not part of it.
	// I should see no balance with anyone.
	db := &mockDBPort{
		expenses: []domain.Expense{
			{ID: 1, HouseholdID: 1, PaidByUserID: 102, Amount: 90.0},
		},
		splits: []domain.Split{
			{ExpenseID: 1, UserID: 102, Amount: 30.0},
			{ExpenseID: 1, UserID: 103, Amount: 30.0},
			{ExpenseID: 1, UserID: 104, Amount: 30.0},
		},
	}
	app := api.NewApplication(db)

	balances, err := app.GetPairwiseBalances(1, 101)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(balances) != 0 {
		t.Errorf("expected 0 balances (not part of any expense), got %+v", balances)
	}
}

func TestGetPairwiseBalances_SettlementZerosOut(t *testing.T) {
	// I (101) paid 100, split 50/50 with 102. → 102 owes me 50.
	// 102 settled 50 to me.                   → balance is 0 → omitted from result.
	db := &mockDBPort{
		expenses: []domain.Expense{
			{ID: 1, HouseholdID: 1, PaidByUserID: 101, Amount: 100.0},
		},
		splits: []domain.Split{
			{ExpenseID: 1, UserID: 101, Amount: 50.0},
			{ExpenseID: 1, UserID: 102, Amount: 50.0},
		},
		householdSettlements: []domain.Settlement{
			{FromUserID: 102, ToUserID: 101, Amount: 50.0},
		},
	}
	app := api.NewApplication(db)

	balances, err := app.GetPairwiseBalances(1, 101)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(balances) != 0 {
		t.Errorf("expected 0 balances after settlement, got %+v", balances)
	}
}

func TestGetPairwiseBalances_MultipleOthers(t *testing.T) {
	// I (101) paid 90, split among 101/102/103 → 102 and 103 each owe me 30.
	db := &mockDBPort{
		expenses: []domain.Expense{
			{ID: 1, HouseholdID: 1, PaidByUserID: 101, Amount: 90.0},
		},
		splits: []domain.Split{
			{ExpenseID: 1, UserID: 101, Amount: 30.0},
			{ExpenseID: 1, UserID: 102, Amount: 30.0},
			{ExpenseID: 1, UserID: 103, Amount: 30.0},
		},
	}
	app := api.NewApplication(db)

	balances, err := app.GetPairwiseBalances(1, 101)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(balances) != 2 {
		t.Fatalf("expected 2 pair balances, got %d", len(balances))
	}
	byUser := map[int64]float64{}
	for _, b := range balances {
		byUser[b.OtherUserID] = b.Amount
	}
	if byUser[102] != 30.0 || byUser[103] != 30.0 {
		t.Errorf("expected 102=30 and 103=30, got %+v", byUser)
	}
}

// === GetPairwiseBreakdown Tests ===

func TestGetPairwiseBreakdown_OnlyExpensesInvolvingBoth(t *testing.T) {
	// E1: I paid, both involved — included as I_PAID_FOR_THEM
	// E2: other paid, both involved — included as THEY_PAID_FOR_ME
	// E3: someone else paid, neither I nor other present — excluded
	// E4: I paid, only third user split — excluded (other not involved)
	db := &mockDBPort{
		expenses: []domain.Expense{
			{ID: 1, HouseholdID: 1, PaidByUserID: 101, Amount: 100, Description: "Groceries", Date: "2026-05-01"},
			{ID: 2, HouseholdID: 1, PaidByUserID: 102, Amount: 60, Description: "Beer", Date: "2026-05-02"},
			{ID: 3, HouseholdID: 1, PaidByUserID: 103, Amount: 40, Description: "Bread (no me)", Date: "2026-05-03"},
			{ID: 4, HouseholdID: 1, PaidByUserID: 101, Amount: 20, Description: "Stuff for 103", Date: "2026-05-04"},
		},
		splits: []domain.Split{
			{ExpenseID: 1, UserID: 101, Amount: 50}, {ExpenseID: 1, UserID: 102, Amount: 50},
			{ExpenseID: 2, UserID: 101, Amount: 30}, {ExpenseID: 2, UserID: 102, Amount: 30},
			{ExpenseID: 3, UserID: 103, Amount: 20}, {ExpenseID: 3, UserID: 104, Amount: 20},
			{ExpenseID: 4, UserID: 101, Amount: 10}, {ExpenseID: 4, UserID: 103, Amount: 10},
		},
	}
	app := api.NewApplication(db)

	details, err := app.GetPairwiseBreakdown(1, 101, 102)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(details) != 2 {
		t.Fatalf("expected 2 detail rows (E1 + E2), got %d: %+v", len(details), details)
	}

	byID := map[int64]domain.PairExpenseDetail{}
	for _, d := range details {
		byID[d.ExpenseID] = d
	}

	if byID[1].Direction != domain.PairDirectionIPaidForThem {
		t.Errorf("E1 should be I_PAID_FOR_THEM, got %s", byID[1].Direction)
	}
	if byID[1].Amount != 50.0 {
		t.Errorf("E1 amount should be 50 (their share), got %f", byID[1].Amount)
	}
	if byID[2].Direction != domain.PairDirectionTheyPaidForMe {
		t.Errorf("E2 should be THEY_PAID_FOR_ME, got %s", byID[2].Direction)
	}
	if byID[2].Amount != 30.0 {
		t.Errorf("E2 amount should be 30 (my share), got %f", byID[2].Amount)
	}
	if byID[2].Description != "Beer" {
		t.Errorf("E2 description lost: %q", byID[2].Description)
	}
}

func TestGetPairwiseBreakdown_IncludesSettlements(t *testing.T) {
	db := &mockDBPort{
		householdSettlements: []domain.Settlement{
			{FromUserID: 101, ToUserID: 102, Amount: 20.0},
			{FromUserID: 102, ToUserID: 101, Amount: 5.0},
			{FromUserID: 103, ToUserID: 102, Amount: 99.0}, // unrelated, must be filtered
		},
	}
	app := api.NewApplication(db)

	details, err := app.GetPairwiseBreakdown(1, 101, 102)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(details) != 2 {
		t.Fatalf("expected 2 settlement rows, got %d", len(details))
	}

	var iSettled, theySettled bool
	for _, d := range details {
		if d.Direction == domain.PairDirectionISettled && d.Amount == 20.0 {
			iSettled = true
		}
		if d.Direction == domain.PairDirectionTheySettled && d.Amount == 5.0 {
			theySettled = true
		}
		if d.ExpenseID != 0 {
			t.Errorf("settlement rows should have ExpenseID=0, got %d", d.ExpenseID)
		}
	}
	if !iSettled || !theySettled {
		t.Errorf("expected both I_SETTLED and THEY_SETTLED rows, got %+v", details)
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

func TestGetExpensesTracksLinkedPayments(t *testing.T) {
	db := &mockDBPort{
		expenses: []domain.Expense{
			{ID: 10, HouseholdID: 1, PaidByUserID: 101, Amount: 100, Description: "Internet"},
		},
		splits: []domain.Split{
			{ExpenseID: 10, UserID: 101, Amount: 50},
			{ExpenseID: 10, UserID: 102, Amount: 50},
		},
		householdSettlements: []domain.Settlement{
			{ExpenseID: 10, FromUserID: 102, ToUserID: 101, Amount: 20},
			{FromUserID: 102, ToUserID: 101, Amount: 99}, // Legacy payment is not tied to this expense.
		},
	}

	details, err := api.NewApplication(db).GetExpenses(1)
	if err != nil {
		t.Fatalf("GetExpenses returned error: %v", err)
	}
	if len(details) != 1 {
		t.Fatalf("expected one expense, got %d", len(details))
	}
	if details[0].FullyPaid {
		t.Fatal("expense should remain unpaid after a partial linked payment")
	}
	if got := details[0].Shares[1].PaidAmount; got != 20 {
		t.Fatalf("linked paid amount = %.2f, want 20.00", got)
	}
}

func TestSettleExpenseRecordsOnlyRemainingShare(t *testing.T) {
	db := &mockDBPort{
		expenses: []domain.Expense{
			{ID: 10, HouseholdID: 1, PaidByUserID: 101, Amount: 100, Description: "Internet"},
		},
		splits: []domain.Split{
			{ExpenseID: 10, UserID: 101, Amount: 50},
			{ExpenseID: 10, UserID: 102, Amount: 50},
		},
		householdSettlements: []domain.Settlement{
			{ExpenseID: 10, FromUserID: 102, ToUserID: 101, Amount: 20},
		},
	}

	err := api.NewApplication(db).SettleExpense(1, 10, 102)
	if err != nil {
		t.Fatalf("SettleExpense returned error: %v", err)
	}
	if len(db.recorded) != 1 {
		t.Fatalf("expected one settlement, got %d", len(db.recorded))
	}
	if got := db.recorded[0]; got.Amount != 30 || got.ExpenseID != 10 || got.ToUserID != 101 {
		t.Fatalf("unexpected settlement: %+v", got)
	}
}

func TestDeleteExpenseRequiresPayerAndFullPayment(t *testing.T) {
	base := &mockDBPort{
		expenses: []domain.Expense{
			{ID: 10, HouseholdID: 1, PaidByUserID: 101, Amount: 100, Description: "Internet"},
		},
		splits: []domain.Split{
			{ExpenseID: 10, UserID: 101, Amount: 50},
			{ExpenseID: 10, UserID: 102, Amount: 50},
		},
	}
	app := api.NewApplication(base)

	if err := app.DeleteExpense(1, 10, 102); err == nil {
		t.Fatal("non-payer should not be able to delete an expense")
	}
	if err := app.DeleteExpense(1, 10, 101); err == nil {
		t.Fatal("unpaid expense should not be deletable")
	}

	base.householdSettlements = []domain.Settlement{
		{ExpenseID: 10, FromUserID: 102, ToUserID: 101, Amount: 50},
	}
	if err := app.DeleteExpense(1, 10, 101); err != nil {
		t.Fatalf("fully paid expense should be deletable: %v", err)
	}
	if base.deletedID != 10 {
		t.Fatalf("deleted expense ID = %d, want 10", base.deletedID)
	}
}

func TestRentConfigurationAndPayment(t *testing.T) {
	db := &mockDBPort{}
	app := api.NewApplication(db)

	status, err := app.SetRentConfig(1, 1200, 1, "2026-06")
	if err != nil {
		t.Fatalf("SetRentConfig returned error: %v", err)
	}
	if status.Amount != 1200 || status.DueDay != 1 {
		t.Fatalf("unexpected rent status: %+v", status)
	}
	if err := app.MarkRentPaid(1, 101, "2026-06"); err != nil {
		t.Fatalf("MarkRentPaid returned error: %v", err)
	}
	status, err = app.GetRentStatus(1, 101, "2026-06")
	if err != nil {
		t.Fatalf("GetRentStatus returned error: %v", err)
	}
	if !status.Paid {
		t.Fatal("rent should be marked paid")
	}
}
