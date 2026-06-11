package ports

import "github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/domain"

type DBPort interface {
	LogExpense(expense *domain.Expense, splits []domain.Split) (*domain.Expense, error)
	GetHouseholdExpenses(householdID int64) ([]domain.Expense, error)
	GetExpense(householdID int64, expenseID int64) (*domain.Expense, error)
	GetExpenseSplits(expenseID int64) ([]domain.Split, error)
	DeleteExpense(expenseID int64) error
	AddPaymentMethod(profile *domain.PaymentProfile) error
	GetPaymentMethod(userID int64) (*domain.PaymentProfile, error)
	GetHouseholdSplits(householdID int64) ([]domain.Split, error) // Gets all splits for a household to calculate balances
	RecordSettlement(householdID int64, fromUserID int64, toUserID int64, amount float64, expenseID int64) error
	GetSettlements(householdID int64) ([]domain.Split, error)               // Legacy: returns settlements aplained as +/- splits (used by GetHouseholdBalance)
	GetHouseholdSettlements(householdID int64) ([]domain.Settlement, error) // Directed: returns settlements with FromUserID/ToUserID preserved
	GetRentStatus(householdID int64, userID int64, period string) (*domain.RentStatus, error)
	SetRentConfig(householdID int64, amount float64, dueDay int32, period string) (*domain.RentStatus, error)
	MarkRentPaid(householdID int64, userID int64, period string) error
}
