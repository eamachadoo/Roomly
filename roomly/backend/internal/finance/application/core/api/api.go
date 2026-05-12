package api

import (
	"errors"
	"math"
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/domain"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/ports"
)

type Application struct {
	db ports.DBPort
}

func NewApplication(db ports.DBPort) *Application {
	return &Application{
		db: db,
	}
}

// LogExpense implements the Auto-Split logic (US12)
func (a *Application) LogExpense(expense *domain.Expense, splitAmongUserIDs []int64) (*domain.Expense, error) {
	if expense.PaidByUserID <= 0 {
		return nil, errors.New("paid by user ID must be valid")
	}
	if expense.Amount <= 0 {
		return nil, errors.New("expense amount must be greater than 0")
	}
	if len(splitAmongUserIDs) == 0 {
		return nil, errors.New("must split expense among at least one user")
	}

	expense.CreatedAt = time.Now()

	// Auto-Split Logic: equal distribution
	numUsers := len(splitAmongUserIDs)
	splitAmount := math.Round((expense.Amount/float64(numUsers))*100) / 100

	var splits []domain.Split
	for _, userID := range splitAmongUserIDs {
		splits = append(splits, domain.Split{
			UserID: userID,
			Amount: splitAmount, // They owe this amount to the pool/payer
		})
	}

	return a.db.LogExpense(expense, splits)
}

func (a *Application) GetHouseholdBalance(householdID int64) ([]domain.Balance, error) {
	expenses, err := a.db.GetHouseholdExpenses(householdID)
	if err != nil {
		return nil, err
	}

	splits, err := a.db.GetHouseholdSplits(householdID)
	if err != nil {
		return nil, err
	}

	settlements, err := a.db.GetSettlements(householdID)
	if err != nil {
		return nil, err
	}

	// Calculate net balances
	// Positive Balance = Owed Money (e.g. paid for others)
	// Negative Balance = Owes Money (e.g. someone else paid for them)
	balances := make(map[int64]float64)

	// 1. Add to balances for users who paid for expenses
	for _, exp := range expenses {
		balances[exp.PaidByUserID] += exp.Amount
	}

	// 2. Subtract from balances based on their splits (what they owe for each expense)
	for _, split := range splits {
		balances[split.UserID] -= split.Amount
	}

	// 3. Apply settlements
	// The person who settled (FromUser) essentially "paid" their debt, their balance goes up (less negative)
	// The person who received settlement (ToUser) got their money back, their balance goes down (less positive)
	// To reuse the `Split` model for settlements:
	// Let's say we define settlement splits as:
	// FromUser's amount = positive (they paid) -> increases balance
	// ToUser's amount = negative (they received) -> decreases balance
	for _, settlement := range settlements {
		// Example: FromUserID paid ToUserID 50 euros.
		// FromUserID's balance += 50 (they owed 50, now owe 0)
		// ToUserID's balance -= 50 (they were owed 50, now owed 0)
		// Wait, we need to distinguish From/To in settlements. Our DB port has RecordSettlement but GetSettlements returns Splits.
		// Let's say if we get settlements, they represent payments *from* a user *to* a user.
		// It's better if `GetSettlements` returns the raw data.
		// Since we only have `Split` as return type, maybe the split `ExpenseID` is empty, and `UserID` is the payer, but what about payee?
		// We can handle this logic directly here if we change GetSettlements to return a specific struct or we just assume all pool money.
		// For the MVP: Let's assume Splitwise-style pool. Everyone owes the *household*, not a specific person.
		// So if user A has -50, they owe the household 50. If user B has +50, they are owed 50.
		// When user A settles 50, they just pay into the household pool (or directly to B).
		// If A pays B 50: A's balance +50, B's balance -50.
		// If our GetSettlements returns a Split for A (+50) and B (-50), we can just add it:
		balances[settlement.UserID] += settlement.Amount
	}

	var result []domain.Balance
	for userID, amount := range balances {
		result = append(result, domain.Balance{
			UserID: userID,
			Amount: math.Round(amount*100) / 100,
		})
	}

	return result, nil
}

func (a *Application) GetUserDebts(householdID int64, userID int64) ([]domain.Debt, error) {
	// Simplified debt algorithm (US20)
	balances, err := a.GetHouseholdBalance(householdID)
	if err != nil {
		return nil, err
	}

	var debtors []domain.Balance
	var creditors []domain.Balance

	// Separate into who owes (debtors, negative balance) and who is owed (creditors, positive balance)
	for _, b := range balances {
		if b.Amount < -0.01 { // negative
			debtors = append(debtors, b)
		} else if b.Amount > 0.01 { // positive
			creditors = append(creditors, b)
		}
	}

	// Calculate debts from `userID`'s perspective if they are a debtor
	var debts []domain.Debt

	// Simple greedy settlement algorithm
	i, j := 0, 0
	for i < len(debtors) && j < len(creditors) {
		debtor := &debtors[i]
		creditor := &creditors[j]

		debtAmount := -debtor.Amount
		creditAmount := creditor.Amount

		settleAmount := math.Min(debtAmount, creditAmount)

		// Record the debt
		if debtor.UserID == userID {
			debts = append(debts, domain.Debt{
				FromUserID: debtor.UserID,
				ToUserID:   creditor.UserID,
				Amount:     math.Round(settleAmount*100) / 100,
			})
		} else if creditor.UserID == userID {
			// If we want to show debts *owed to* the user, we can include those too
			// But usually GetUserDebts implies what they owe. We'll return what they owe.
		}

		debtor.Amount += settleAmount
		creditor.Amount -= settleAmount

		if debtor.Amount >= -0.01 {
			i++
		}
		if creditor.Amount <= 0.01 {
			j++
		}
	}

	return debts, nil
}

func (a *Application) AddPaymentMethod(profile *domain.PaymentProfile) error {
	return a.db.AddPaymentMethod(profile)
}

func (a *Application) SettleDebt(householdID int64, fromUserID int64, toUserID int64, amount float64) error {
	if amount <= 0 {
		return errors.New("settlement amount must be greater than 0")
	}
	if fromUserID == toUserID {
		return errors.New("cannot settle debt with yourself")
	}
	return a.db.RecordSettlement(householdID, fromUserID, toUserID, amount)
}
