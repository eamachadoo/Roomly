package db

import (
	"errors"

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
	ExpenseID   *int64 `gorm:"index"`
}

type RentConfig struct {
	gorm.Model
	HouseholdID int64 `gorm:"uniqueIndex"`
	Amount      float64
	DueDay      int32
}

type RentPayment struct {
	gorm.Model
	HouseholdID int64  `gorm:"uniqueIndex:idx_rent_payment_period"`
	UserID      int64  `gorm:"uniqueIndex:idx_rent_payment_period"`
	Period      string `gorm:"uniqueIndex:idx_rent_payment_period"`
}

func NewAdapter(db *gorm.DB) (*Adapter, error) {
	err := db.AutoMigrate(&Expense{}, &Split{}, &PaymentProfile{}, &Settlement{}, &RentConfig{}, &RentPayment{})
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
	if err := a.db.Where("household_id = ?", householdID).Order("date desc, id desc").Find(&dbExpenses).Error; err != nil {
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

func (a *Adapter) GetExpense(householdID int64, expenseID int64) (*domain.Expense, error) {
	var expense Expense
	if err := a.db.Where("household_id = ? AND id = ?", householdID, expenseID).First(&expense).Error; err != nil {
		return nil, err
	}
	return &domain.Expense{
		ID:           int64(expense.ID),
		HouseholdID:  expense.HouseholdID,
		PaidByUserID: expense.PaidByUserID,
		Amount:       expense.Amount,
		Description:  expense.Description,
		Date:         expense.Date,
		CreatedAt:    expense.CreatedAt,
	}, nil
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

func (a *Adapter) DeleteExpense(expenseID int64) error {
	return a.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("expense_id = ?", expenseID).Delete(&Split{}).Error; err != nil {
			return err
		}
		if err := tx.Where("expense_id = ?", expenseID).Delete(&Settlement{}).Error; err != nil {
			return err
		}
		return tx.Delete(&Expense{}, expenseID).Error
	})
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
		Where("expenses.household_id = ? AND expenses.deleted_at IS NULL", householdID).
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

func (a *Adapter) RecordSettlement(householdID int64, fromUserID int64, toUserID int64, amount float64, expenseID int64) error {
	var linkedExpenseID *int64
	if expenseID > 0 {
		linkedExpenseID = &expenseID
	}
	s := Settlement{
		HouseholdID: householdID,
		FromUserID:  fromUserID,
		ToUserID:    toUserID,
		Amount:      amount,
		ExpenseID:   linkedExpenseID,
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
		expenseID := int64(0)
		if s.ExpenseID != nil {
			expenseID = *s.ExpenseID
		}
		res = append(res, domain.Settlement{
			FromUserID: s.FromUserID,
			ToUserID:   s.ToUserID,
			Amount:     s.Amount,
			ExpenseID:  expenseID,
			CreatedAt:  s.CreatedAt,
		})
	}
	return res, nil
}

func (a *Adapter) GetRentStatus(householdID int64, userID int64, period string) (*domain.RentStatus, error) {
	status := &domain.RentStatus{
		HouseholdID: householdID,
		DueDay:      1,
		Period:      period,
	}

	var config RentConfig
	err := a.db.Where("household_id = ?", householdID).First(&config).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	if err == nil {
		status.Amount = config.Amount
		status.DueDay = config.DueDay
	}

	var count int64
	if err := a.db.Model(&RentPayment{}).
		Where("household_id = ? AND user_id = ? AND period = ?", householdID, userID, period).
		Count(&count).Error; err != nil {
		return nil, err
	}
	status.Paid = count > 0
	return status, nil
}

func (a *Adapter) SetRentConfig(householdID int64, amount float64, dueDay int32, period string) (*domain.RentStatus, error) {
	err := a.db.Transaction(func(tx *gorm.DB) error {
		var config RentConfig
		err := tx.Where("household_id = ?", householdID).First(&config).Error
		switch {
		case err == nil:
			config.Amount = amount
			config.DueDay = dueDay
			if err := tx.Save(&config).Error; err != nil {
				return err
			}
		case errors.Is(err, gorm.ErrRecordNotFound):
			if err := tx.Create(&RentConfig{
				HouseholdID: householdID,
				Amount:      amount,
				DueDay:      dueDay,
			}).Error; err != nil {
				return err
			}
		default:
			return err
		}

		// A changed monthly amount invalidates payment marks for that month.
		return tx.Unscoped().Where("household_id = ? AND period = ?", householdID, period).
			Delete(&RentPayment{}).Error
	})
	if err != nil {
		return nil, err
	}
	return &domain.RentStatus{
		HouseholdID: householdID,
		Amount:      amount,
		DueDay:      dueDay,
		Period:      period,
	}, nil
}

func (a *Adapter) MarkRentPaid(householdID int64, userID int64, period string) error {
	var payment RentPayment
	err := a.db.Where("household_id = ? AND user_id = ? AND period = ?", householdID, userID, period).
		First(&payment).Error
	if err == nil {
		return nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	return a.db.Create(&RentPayment{
		HouseholdID: householdID,
		UserID:      userID,
		Period:      period,
	}).Error
}
