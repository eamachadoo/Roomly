package grpc_test

import (
	"context"
	"errors"
	"testing"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/adapters/grpc"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/domain"
	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/finance/v1"
)

type mockAPIPort struct {
	logExpenseRes *domain.Expense
	logExpenseErr error
	getBalanceRes []domain.Balance
	getBalanceErr error
	getDebtsRes   []domain.Debt
	getDebtsErr   error
	addPaymentErr error
	settleDebtErr error
}

func (m *mockAPIPort) LogExpense(expense *domain.Expense, splitAmongUserIDs []int64) (*domain.Expense, error) {
	return m.logExpenseRes, m.logExpenseErr
}
func (m *mockAPIPort) GetHouseholdBalance(householdID int64) ([]domain.Balance, error) {
	return m.getBalanceRes, m.getBalanceErr
}
func (m *mockAPIPort) GetUserDebts(householdID int64, userID int64) ([]domain.Debt, error) {
	return m.getDebtsRes, m.getDebtsErr
}
func (m *mockAPIPort) AddPaymentMethod(profile *domain.PaymentProfile) error {
	return m.addPaymentErr
}
func (m *mockAPIPort) SettleDebt(householdID int64, fromUserID int64, toUserID int64, amount float64) error {
	return m.settleDebtErr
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

func TestGetUserDebts(t *testing.T) {
	mockAPI := &mockAPIPort{
		getDebtsRes: []domain.Debt{
			{FromUserID: 101, ToUserID: 102, Amount: 25.0},
		},
	}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.GetUserDebtsRequest{
		HouseholdId: 1,
		UserId:      101,
	}

	res, err := adapter.GetUserDebts(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(res.Debts) != 1 {
		t.Fatalf("expected 1 debt, got %d", len(res.Debts))
	}
	if res.Debts[0].Amount != 25.0 {
		t.Errorf("expected debt amount 25.0, got %f", res.Debts[0].Amount)
	}
}

func TestGetUserDebts_NoneOwed(t *testing.T) {
	mockAPI := &mockAPIPort{
		getDebtsRes: []domain.Debt{},
	}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.GetUserDebtsRequest{
		HouseholdId: 1,
		UserId:      101,
	}

	res, err := adapter.GetUserDebts(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(res.Debts) != 0 {
		t.Errorf("expected 0 debts, got %d", len(res.Debts))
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
