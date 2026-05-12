package domain

import "time"

type Expense struct {
	ID           int64
	HouseholdID  int64
	PaidByUserID int64
	Amount       float64
	Description  string
	Date         string // e.g. "2026-05-07"
	CreatedAt    time.Time
}

type Split struct {
	ID        int64
	ExpenseID int64
	UserID    int64
	Amount    float64
}

type Debt struct {
	FromUserID int64
	ToUserID   int64
	Amount     float64
}

type Balance struct {
	UserID int64
	Amount float64
}

type PaymentProfile struct {
	UserID            int64
	PaymentMethod     string
	AccountIdentifier string
}
