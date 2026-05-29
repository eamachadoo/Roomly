package api_test

import (
	"testing"
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/api"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/domain"
)

// Fixed "now" for deterministic tests. Expenses with createdAt < now-threshold
// are aging; everything else is fresh.
var agingNow = time.Date(2026, time.May, 28, 12, 0, 0, 0, time.UTC)

func daysAgo(d int) time.Time {
	return agingNow.AddDate(0, 0, -d)
}

// One helper expense paid by `payer` for total `amount` split among `among`.
// Returns the expense (with id) and the splits slice.
func mkExpense(id int64, payer int64, amount float64, createdAt time.Time, among ...int64) (domain.Expense, []domain.Split) {
	share := amount / float64(len(among))
	exp := domain.Expense{
		ID:           id,
		HouseholdID:  1,
		PaidByUserID: payer,
		Amount:       amount,
		Description:  "test",
		CreatedAt:    createdAt,
	}
	var splits []domain.Split
	for _, u := range among {
		splits = append(splits, domain.Split{
			ID:        id*10 + u, // arbitrary
			ExpenseID: id,
			UserID:    u,
			Amount:    share,
		})
	}
	return exp, splits
}

func TestGetAgingDebts_RecentDebtsAreExcluded(t *testing.T) {
	// Alice (1) paid 30 for Alice+Bob 2 days ago. Bob owes Alice 15 — but only
	// for 2 days, threshold is 7 → debt is NOT aging.
	exp, sp := mkExpense(1, 1, 30, daysAgo(2), 1, 2)
	db := &mockDBPort{
		expenses: []domain.Expense{exp},
		splits:   sp,
	}
	app := api.NewApplication(db)

	got, err := app.GetAgingDebts(1, agingNow, 7*24*time.Hour)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(got) != 0 {
		t.Errorf("expected 0 aging debts (recent only), got %d: %+v", len(got), got)
	}
}

func TestGetAgingDebts_OldUnsettledDebtIsReturned(t *testing.T) {
	// Alice (1) paid 30 for Alice+Bob 10 days ago. Bob owes Alice 15, unsettled
	// for 10 days, threshold 7 → debt IS aging.
	createdAt := daysAgo(10)
	exp, sp := mkExpense(1, 1, 30, createdAt, 1, 2)
	db := &mockDBPort{
		expenses: []domain.Expense{exp},
		splits:   sp,
	}
	app := api.NewApplication(db)

	got, err := app.GetAgingDebts(1, agingNow, 7*24*time.Hour)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(got) != 1 {
		t.Fatalf("expected 1 aging debt, got %d: %+v", len(got), got)
	}
	d := got[0]
	if d.DebtorUserID != 2 {
		t.Errorf("debtor: got %d, want 2 (Bob)", d.DebtorUserID)
	}
	if d.CreditorUserID != 1 {
		t.Errorf("creditor: got %d, want 1 (Alice)", d.CreditorUserID)
	}
	if d.Amount < 14.99 || d.Amount > 15.01 {
		t.Errorf("amount: got %f, want ~15.00", d.Amount)
	}
	if !d.OldestExpenseAt.Equal(createdAt) {
		t.Errorf("oldest expense at: got %v, want %v", d.OldestExpenseAt, createdAt)
	}
}

func TestGetAgingDebts_MultipleExpensesUsesOldest(t *testing.T) {
	// Alice paid two times for Bob: once 12 days ago, once 3 days ago.
	// Aggregate debt is aging because the OLDEST expense is past threshold.
	old, oldSp := mkExpense(1, 1, 10, daysAgo(12), 1, 2)
	recent, recentSp := mkExpense(2, 1, 20, daysAgo(3), 1, 2)
	db := &mockDBPort{
		expenses: []domain.Expense{old, recent},
		splits:   append(oldSp, recentSp...),
	}
	app := api.NewApplication(db)

	got, err := app.GetAgingDebts(1, agingNow, 7*24*time.Hour)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(got) != 1 {
		t.Fatalf("expected 1 aging pair, got %d: %+v", len(got), got)
	}
	if expected := daysAgo(12); !got[0].OldestExpenseAt.Equal(expected) {
		t.Errorf("oldest expense at: got %v, want %v (the older of the two)", got[0].OldestExpenseAt, expected)
	}
	// Bob owes Alice 5 + 10 = 15 total.
	if got[0].Amount < 14.99 || got[0].Amount > 15.01 {
		t.Errorf("amount: got %f, want ~15.00", got[0].Amount)
	}
}

func TestGetAgingDebts_FullyOffsetByCounterExpenseIsExcluded(t *testing.T) {
	// Alice paid 20 for both (old). Bob paid 20 for both (also old).
	// Net debt is zero in both directions → nothing aging.
	aExp, aSp := mkExpense(1, 1, 20, daysAgo(15), 1, 2)
	bExp, bSp := mkExpense(2, 2, 20, daysAgo(14), 1, 2)
	db := &mockDBPort{
		expenses: []domain.Expense{aExp, bExp},
		splits:   append(aSp, bSp...),
	}
	app := api.NewApplication(db)

	got, err := app.GetAgingDebts(1, agingNow, 7*24*time.Hour)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(got) != 0 {
		t.Errorf("expected 0 aging debts (net zero), got %d: %+v", len(got), got)
	}
}

func TestGetAgingDebts_SettlementOffsetsDebt(t *testing.T) {
	// Alice paid 30 for both 10 days ago → Bob owes Alice 15.
	// Then Bob settled 15 → debt is zero, NOT aging.
	exp, sp := mkExpense(1, 1, 30, daysAgo(10), 1, 2)
	db := &mockDBPort{
		expenses: []domain.Expense{exp},
		splits:   sp,
		householdSettlements: []domain.Settlement{
			{FromUserID: 2, ToUserID: 1, Amount: 15},
		},
	}
	app := api.NewApplication(db)

	got, err := app.GetAgingDebts(1, agingNow, 7*24*time.Hour)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(got) != 0 {
		t.Errorf("expected 0 aging debts after full settlement, got %d: %+v", len(got), got)
	}
}
