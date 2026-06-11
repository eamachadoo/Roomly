package grpc_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/adapters/grpc"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/domain"
	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/finance/v1"
)

type mockAPIPort struct {
	logExpenseRes              *domain.Expense
	logExpenseErr              error
	getExpensesRes             []domain.ExpenseDetail
	getExpensesErr             error
	getBalanceRes              []domain.Balance
	getBalanceErr              error
	getPairBalancesRes         []domain.PairBalance
	getPairBalancesErr         error
	getBreakdownRes            []domain.PairExpenseDetail
	getBreakdownErr            error
	addPaymentErr              error
	settleDebtErr              error
	settleExpenseErr           error
	deleteExpenseErr           error
	rentStatus                 *domain.RentStatus
	rentErr                    error
	getAgingDebtsRes           []domain.AgingDebt
	getAgingDebtsErr           error
	getAgingDebtsLastThreshold time.Duration
}

func (m *mockAPIPort) LogExpense(expense *domain.Expense, splitAmongUserIDs []int64) (*domain.Expense, error) {
	return m.logExpenseRes, m.logExpenseErr
}
func (m *mockAPIPort) GetExpenses(householdID int64) ([]domain.ExpenseDetail, error) {
	return m.getExpensesRes, m.getExpensesErr
}
func (m *mockAPIPort) GetHouseholdBalance(householdID int64) ([]domain.Balance, error) {
	return m.getBalanceRes, m.getBalanceErr
}
func (m *mockAPIPort) GetPairwiseBalances(householdID, userID int64) ([]domain.PairBalance, error) {
	return m.getPairBalancesRes, m.getPairBalancesErr
}
func (m *mockAPIPort) GetPairwiseBreakdown(householdID, userA, userB int64) ([]domain.PairExpenseDetail, error) {
	return m.getBreakdownRes, m.getBreakdownErr
}
func (m *mockAPIPort) AddPaymentMethod(profile *domain.PaymentProfile) error {
	return m.addPaymentErr
}
func (m *mockAPIPort) SettleDebt(householdID int64, fromUserID int64, toUserID int64, amount float64) error {
	return m.settleDebtErr
}
func (m *mockAPIPort) SettleExpense(householdID int64, expenseID int64, userID int64) error {
	return m.settleExpenseErr
}
func (m *mockAPIPort) DeleteExpense(householdID int64, expenseID int64, requesterUserID int64) error {
	return m.deleteExpenseErr
}
func (m *mockAPIPort) GetRentStatus(householdID int64, userID int64, period string) (*domain.RentStatus, error) {
	return m.rentStatus, m.rentErr
}
func (m *mockAPIPort) SetRentConfig(householdID int64, amount float64, dueDay int32, period string) (*domain.RentStatus, error) {
	return m.rentStatus, m.rentErr
}
func (m *mockAPIPort) MarkRentPaid(householdID int64, userID int64, period string) error {
	return m.rentErr
}
func (m *mockAPIPort) GetAgingDebts(householdID int64, now time.Time, threshold time.Duration) ([]domain.AgingDebt, error) {
	m.getAgingDebtsLastThreshold = threshold
	return m.getAgingDebtsRes, m.getAgingDebtsErr
}

func TestLogExpense(t *testing.T) {
	mockAPI := &mockAPIPort{
		logExpenseRes: &domain.Expense{
			ID:           1,
			HouseholdID:  1,
			PaidByUserID: 101,
			Amount:       50.0,
			Description:  "Groceries",
		},
	}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.LogExpenseRequest{
		HouseholdId:       1,
		PaidByUserId:      101,
		Amount:            50.0,
		Description:       "Groceries",
		SplitAmongUserIds: []int64{101, 102},
	}

	res, err := adapter.LogExpense(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Expense.Id != 1 {
		t.Errorf("expected expense ID 1, got %d", res.Expense.Id)
	}
	if res.Expense.Amount != 50.0 {
		t.Errorf("expected amount 50.0, got %f", res.Expense.Amount)
	}
}

func TestLogExpense_Error(t *testing.T) {
	mockAPI := &mockAPIPort{
		logExpenseErr: errors.New("expense amount must be greater than 0"),
	}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.LogExpenseRequest{
		HouseholdId:       1,
		PaidByUserId:      0, // invalid
		Amount:            -10.0,
		SplitAmongUserIds: []int64{101},
	}

	_, err := adapter.LogExpense(context.Background(), req)
	if err == nil {
		t.Fatal("expected error, got nil")
	}
}

func TestGetHouseholdBalance(t *testing.T) {
	mockAPI := &mockAPIPort{
		getBalanceRes: []domain.Balance{
			{UserID: 101, Amount: 25.0},
			{UserID: 102, Amount: -25.0},
		},
	}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.GetHouseholdBalanceRequest{
		HouseholdId: 1,
	}

	res, err := adapter.GetHouseholdBalance(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(res.Balances) != 2 {
		t.Fatalf("expected 2 balances, got %d", len(res.Balances))
	}
	if res.Balances[0].UserId != 101 {
		t.Errorf("expected user ID 101, got %d", res.Balances[0].UserId)
	}
}

func TestGetHouseholdBalance_Error(t *testing.T) {
	mockAPI := &mockAPIPort{
		getBalanceErr: errors.New("database error"),
	}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.GetHouseholdBalanceRequest{
		HouseholdId: 1,
	}

	_, err := adapter.GetHouseholdBalance(context.Background(), req)
	if err == nil {
		t.Fatal("expected error, got nil")
	}
}

func TestAddPaymentMethod(t *testing.T) {
	mockAPI := &mockAPIPort{}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.AddPaymentMethodRequest{
		Profile: &pb.PaymentProfile{
			UserId:            101,
			PaymentMethod:     "bank_transfer",
			AccountIdentifier: "PT50000201231234567890172",
		},
	}

	res, err := adapter.AddPaymentMethod(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.Success {
		t.Error("expected success to be true")
	}
}

func TestAddPaymentMethod_Error(t *testing.T) {
	mockAPI := &mockAPIPort{
		addPaymentErr: errors.New("duplicate payment method"),
	}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.AddPaymentMethodRequest{
		Profile: &pb.PaymentProfile{
			UserId:            101,
			PaymentMethod:     "bank_transfer",
			AccountIdentifier: "PT50000201231234567890172",
		},
	}

	_, err := adapter.AddPaymentMethod(context.Background(), req)
	if err == nil {
		t.Fatal("expected error, got nil")
	}
}

func TestSettleDebt(t *testing.T) {
	mockAPI := &mockAPIPort{}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.SettleDebtRequest{
		HouseholdId: 1,
		FromUserId:  101,
		ToUserId:    102,
		Amount:      25.0,
	}

	res, err := adapter.SettleDebt(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.Success {
		t.Error("expected success to be true")
	}
}

func TestSettleDebt_Error(t *testing.T) {
	mockAPI := &mockAPIPort{
		settleDebtErr: errors.New("settlement amount must be greater than 0"),
	}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.SettleDebtRequest{
		HouseholdId: 1,
		FromUserId:  101,
		ToUserId:    101, // same user — should fail
		Amount:      -10.0,
	}

	_, err := adapter.SettleDebt(context.Background(), req)
	if err == nil {
		t.Fatal("expected error, got nil")
	}
}

func TestGetAgingDebts_AdaptsDomainToProto(t *testing.T) {
	createdAt := time.Date(2026, time.May, 15, 9, 30, 0, 0, time.UTC)
	mockAPI := &mockAPIPort{
		getAgingDebtsRes: []domain.AgingDebt{
			{
				DebtorUserID:    2,
				CreditorUserID:  1,
				Amount:          15.50,
				OldestExpenseAt: createdAt,
			},
		},
	}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.GetAgingDebtsRequest{
		HouseholdId:   1,
		Now:           "2026-05-28T12:00:00Z",
		ThresholdDays: 7,
	}
	res, err := adapter.GetAgingDebts(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(res.Debts) != 1 {
		t.Fatalf("expected 1 debt, got %d", len(res.Debts))
	}
	d := res.Debts[0]
	if d.DebtorUserId != 2 || d.CreditorUserId != 1 {
		t.Errorf("debtor/creditor: got %d/%d, want 2/1", d.DebtorUserId, d.CreditorUserId)
	}
	if d.Amount != 15.50 {
		t.Errorf("amount: got %f, want 15.50", d.Amount)
	}
	if d.OldestExpenseAt != "2026-05-15T09:30:00Z" {
		t.Errorf("oldest_expense_at: got %q, want RFC3339 form", d.OldestExpenseAt)
	}
	// Verify the application was called with the threshold translated into a duration.
	if mockAPI.getAgingDebtsLastThreshold != 7*24*time.Hour {
		t.Errorf("threshold: got %v, want 7 days", mockAPI.getAgingDebtsLastThreshold)
	}
}

func TestGetAgingDebts_InvalidNowReturnsError(t *testing.T) {
	mockAPI := &mockAPIPort{}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.GetAgingDebtsRequest{HouseholdId: 1, Now: "not-a-date", ThresholdDays: 7}
	if _, err := adapter.GetAgingDebts(context.Background(), req); err == nil {
		t.Fatal("expected error for invalid Now, got nil")
	}
}
