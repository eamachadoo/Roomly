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

type ExpenseShare struct {
	UserID     int64
	Amount     float64
	PaidAmount float64
	Paid       bool
}

type ExpenseDetail struct {
	Expense   Expense
	Shares    []ExpenseShare
	FullyPaid bool
}

type Balance struct {
	UserID int64
	Amount float64
}

// Settlement is a directed payment from one household member to another,
// preserved with direction so pair-wise calculations stay honest.
type Settlement struct {
	FromUserID int64
	ToUserID   int64
	Amount     float64
	ExpenseID  int64
	CreatedAt  time.Time
}

// PairBalance is the net the viewer owes (Amount < 0) or is owed (Amount > 0)
// by a specific other household member, considering only expenses where both
// users participated plus settlements between the two.
type PairBalance struct {
	OtherUserID int64
	Amount      float64
}

const (
	// PairDirectionIPaidForThem: viewer paid an expense and the other user owed a share.
	PairDirectionIPaidForThem = "I_PAID_FOR_THEM"
	// PairDirectionTheyPaidForMe: other user paid an expense and the viewer owed a share.
	PairDirectionTheyPaidForMe = "THEY_PAID_FOR_ME"
	// PairDirectionISettled: viewer paid the other user to settle a debt.
	PairDirectionISettled = "I_SETTLED"
	// PairDirectionTheySettled: other user paid the viewer to settle a debt.
	PairDirectionTheySettled = "THEY_SETTLED"
)

// PairExpenseDetail is one row of the drill-down between two users: an expense
// (or settlement) that contributes to their pair-wise balance, expressed from
// the viewer's perspective via Direction.
type PairExpenseDetail struct {
	ExpenseID   int64 // 0 when this row is a settlement
	Description string
	Date        string // "YYYY-MM-DD"; for settlements use CreatedAt
	Amount      float64
	Direction   string
}

type PaymentProfile struct {
	UserID            int64
	PaymentMethod     string
	AccountIdentifier string
}

type RentStatus struct {
	HouseholdID int64
	Amount      float64
	DueDay      int32
	Period      string
	Paid        bool
}

// AgingDebt represents an outstanding pair-wise debt whose oldest underlying
// expense has not been settled within the configured threshold.
// Amount is always positive: DebtorUserID owes this much to CreditorUserID.
type AgingDebt struct {
	DebtorUserID    int64
	CreditorUserID  int64
	Amount          float64
	OldestExpenseAt time.Time
}
