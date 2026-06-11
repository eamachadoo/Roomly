package ports

import (
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/domain"
)

type APIPort interface {
	LogExpense(expense *domain.Expense, splitAmongUserIDs []int64) (*domain.Expense, error)
	GetExpenses(householdID int64) ([]domain.ExpenseDetail, error)
	GetHouseholdBalance(householdID int64) ([]domain.Balance, error)
	GetPairwiseBalances(householdID int64, userID int64) ([]domain.PairBalance, error)
	GetPairwiseBreakdown(householdID int64, userA int64, userB int64) ([]domain.PairExpenseDetail, error)
	AddPaymentMethod(profile *domain.PaymentProfile) error
	SettleDebt(householdID int64, fromUserID int64, toUserID int64, amount float64) error
	SettleExpense(householdID int64, expenseID int64, userID int64) error
	DeleteExpense(householdID int64, expenseID int64, requesterUserID int64) error
	GetRentStatus(householdID int64, userID int64, period string) (*domain.RentStatus, error)
	SetRentConfig(householdID int64, amount float64, dueDay int32, period string) (*domain.RentStatus, error)
	MarkRentPaid(householdID int64, userID int64, period string) error
	GetAgingDebts(householdID int64, now time.Time, threshold time.Duration) ([]domain.AgingDebt, error)
}
