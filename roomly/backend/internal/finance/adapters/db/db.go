package db

import (
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/domain"
	"gorm.io/gorm"
)

type Adapter struct {
	db *gorm.DB
}

type Expense struct {
	gorm.Model
	HouseholdID  int64
	PaidByUserID int64
	Amount       float64
	Description  string
	Date         string
}

type Split struct {
	gorm.Model
	ExpenseID int64
	UserID    int64
	Amount    float64
}

type PaymentProfile struct {
	gorm.Model
	UserID            int64 `gorm:"uniqueIndex"`
	PaymentMethod     string
	AccountIdentifier string
}

type Settlement struct {
	gorm.Model
	HouseholdID int64
	FromUserID  int64
	ToUserID    int64
	Amount      float64
}

func NewAdapter(db *gorm.DB) (*Adapter, error) {
	err := db.AutoMigrate(&Expense{}, &Split{}, &PaymentProfile{}, &Settlement{})
	if err != nil {
		return nil, err
	}
	return &Adapter{db: db}, nil
}

func (a *Adapter) LogExpense(expense *domain.Expense, splits []domain.Split) (*domain.Expense, error) {
	return expense, a.db.Transaction(func(tx *gorm.DB) error {
		dbExpense := Expense{
			HouseholdID:  expense.HouseholdID,
			PaidByUserID: expense.PaidByUserID,
			Amount:       expense.Amount,
			Description:  expense.Description,
			Date:         expense.Date,
		}

		if err := tx.Create(&dbExpense).Error; err != nil {
			return err
		}

		expense.ID = int64(dbExpense.ID)

		var dbSplits []Split
		for _, s := range splits {
			dbSplits = append(dbSplits, Split{
				ExpenseID: expense.ID,
				UserID:    s.UserID,
				Amount:    s.Amount,
			})
		}

		return tx.Create(&dbSplits).Error
	})
}

func (a *Adapter) GetHouseholdExpenses(householdID int64) ([]domain.Expense, error) {
	var dbExpenses []Expense
	if err := a.db.Where("household_id = ?", householdID).Find(&dbExpenses).Error; err != nil {
		return nil, err
	}

	var expenses []domain.Expense
	for _, e := range dbExpenses {
		expenses = append(expenses, domain.Expense{
			ID:           int64(e.ID),
			HouseholdID:  e.HouseholdID,
			PaidByUserID: e.PaidByUserID,
			Amount:       e.Amount,
			Description:  e.Description,
			Date:         e.Date,
			CreatedAt:    e.CreatedAt,
		})
	}
	return expenses, nil
}

func (a *Adapter) GetExpenseSplits(expenseID int64) ([]domain.Split, error) {
	var dbSplits []Split
	if err := a.db.Where("expense_id = ?", expenseID).Find(&dbSplits).Error; err != nil {
		return nil, err
	}

	var splits []domain.Split
	for _, s := range dbSplits {
		splits = append(splits, domain.Split{
			ID:        int64(s.ID),
			ExpenseID: s.ExpenseID,
			UserID:    s.UserID,
			Amount:    s.Amount,
		})
	}
	return splits, nil
}

func (a *Adapter) AddPaymentMethod(profile *domain.PaymentProfile) error {
	p := PaymentProfile{
		UserID:            profile.UserID,
		PaymentMethod:     profile.PaymentMethod,
		AccountIdentifier: profile.AccountIdentifier,
	}

	var existing PaymentProfile
	if err := a.db.Where("user_id = ?", profile.UserID).First(&existing).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return a.db.Create(&p).Error
		}
		return err
	}

	existing.PaymentMethod = p.PaymentMethod
	existing.AccountIdentifier = p.AccountIdentifier
	return a.db.Save(&existing).Error
}

func (a *Adapter) GetPaymentMethod(userID int64) (*domain.PaymentProfile, error) {
	var p PaymentProfile
	if err := a.db.Where("user_id = ?", userID).First(&p).Error; err != nil {
		return nil, err
	}

	return &domain.PaymentProfile{
		UserID:            p.UserID,
		PaymentMethod:     p.PaymentMethod,
		AccountIdentifier: p.AccountIdentifier,
	}, nil
}

func (a *Adapter) GetHouseholdSplits(householdID int64) ([]domain.Split, error) {
	// Join splits with expenses to filter by household_id
	var dbSplits []Split
	err := a.db.Joins("JOIN expenses ON expenses.id = splits.expense_id").
		Where("expenses.household_id = ?", householdID).
		Find(&dbSplits).Error

	if err != nil {
		return nil, err
	}

	var splits []domain.Split
	for _, s := range dbSplits {
		splits = append(splits, domain.Split{
			ID:        int64(s.ID),
			ExpenseID: s.ExpenseID,
			UserID:    s.UserID,
			Amount:    s.Amount,
		})
	}
	return splits, nil
}

func (a *Adapter) RecordSettlement(householdID int64, fromUserID int64, toUserID int64, amount float64) error {
	s := Settlement{
		HouseholdID: householdID,
		FromUserID:  fromUserID,
		ToUserID:    toUserID,
		Amount:      amount,
	}
	return a.db.Create(&s).Error
}

func (a *Adapter) GetSettlements(householdID int64) ([]domain.Split, error) {
	var dbSettlements []Settlement
	if err := a.db.Where("household_id = ?", householdID).Find(&dbSettlements).Error; err != nil {
		return nil, err
	}

	var results []domain.Split
	for _, s := range dbSettlements {
		// A settlement means fromUser paid toUser.
		// So fromUser balance increases (+), toUser balance decreases (-)
		results = append(results, domain.Split{
			UserID: s.FromUserID,
			Amount: s.Amount, // positive
		})
		results = append(results, domain.Split{
			UserID: s.ToUserID,
			Amount: -s.Amount, // negative
		})
	}

	return results, nil
}

// GetHouseholdSettlements returns settlements with from/to direction preserved,
// used by the pair-wise balance computations.
func (a *Adapter) GetHouseholdSettlements(householdID int64) ([]domain.Settlement, error) {
	var dbSettlements []Settlement
	if err := a.db.Where("household_id = ?", householdID).Order("created_at asc").Find(&dbSettlements).Error; err != nil {
		return nil, err
	}
	res := make([]domain.Settlement, 0, len(dbSettlements))
	for _, s := range dbSettlements {
		res = append(res, domain.Settlement{
			FromUserID: s.FromUserID,
			ToUserID:   s.ToUserID,
			Amount:     s.Amount,
		})
	}
	return res, nil
}
