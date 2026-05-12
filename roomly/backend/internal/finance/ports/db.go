package ports

import "github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/domain"

type DBPort interface {
	LogExpense(expense *domain.Expense, splits []domain.Split) (*domain.Expense, error)
	GetHouseholdExpenses(householdID int64) ([]domain.Expense, error)
	GetExpenseSplits(expenseID int64) ([]domain.Split, error)
	AddPaymentMethod(profile *domain.PaymentProfile) error
	GetPaymentMethod(userID int64) (*domain.PaymentProfile, error)
	GetHouseholdSplits(householdID int64) ([]domain.Split, error) // Gets all splits for a household to calculate balances
	RecordSettlement(householdID int64, fromUserID int64, toUserID int64, amount float64) error
	GetSettlements(householdID int64) ([]domain.Split, error) // Returns negative splits (settlements)
}
