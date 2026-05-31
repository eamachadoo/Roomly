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

// GetPairwiseBalances returns, for each other household member, the net the
// viewer is owed (positive) or owes (negative). Only expenses where both users
// share a split count, plus settlements between the two.
func (a *Application) GetPairwiseBalances(householdID int64, userID int64) ([]domain.PairBalance, error) {
	expenses, err := a.db.GetHouseholdExpenses(householdID)
	if err != nil {
		return nil, err
	}
	splits, err := a.db.GetHouseholdSplits(householdID)
	if err != nil {
		return nil, err
	}
	settlements, err := a.db.GetHouseholdSettlements(householdID)
	if err != nil {
		return nil, err
	}

	// Index splits by expense for fast lookup.
	splitsByExpense := make(map[int64][]domain.Split)
	for _, s := range splits {
		splitsByExpense[s.ExpenseID] = append(splitsByExpense[s.ExpenseID], s)
	}

	// pair_net[other] = positive => other owes me; negative => I owe other
	pairNet := make(map[int64]float64)

	for _, exp := range expenses {
		expenseSplits := splitsByExpense[exp.ID]

		if exp.PaidByUserID == userID {
			// I paid; every other split is a debt owed to me.
			for _, s := range expenseSplits {
				if s.UserID != userID {
					pairNet[s.UserID] += s.Amount
				}
			}
			continue
		}

		// Someone else paid; if I have a split, I owe them.
		for _, s := range expenseSplits {
			if s.UserID == userID {
				pairNet[exp.PaidByUserID] -= s.Amount
				break
			}
		}
	}

	// Settlements: I paid X to other -> reduces what I owe (or increases what other owes me).
	for _, st := range settlements {
		switch {
		case st.FromUserID == userID:
			pairNet[st.ToUserID] += st.Amount
		case st.ToUserID == userID:
			pairNet[st.FromUserID] -= st.Amount
		}
	}

	res := make([]domain.PairBalance, 0, len(pairNet))
	for other, amount := range pairNet {
		// Skip near-zero noise from float rounding.
		if amount > -0.01 && amount < 0.01 {
			continue
		}
		res = append(res, domain.PairBalance{
			OtherUserID: other,
			Amount:      math.Round(amount*100) / 100,
		})
	}
	return res, nil
}

// GetPairwiseBreakdown returns the chronological list of expenses and
// settlements that compose the pair-wise balance between userA (the viewer)
// and userB. Each row is tagged with Direction from userA's perspective.
func (a *Application) GetPairwiseBreakdown(householdID int64, userA int64, userB int64) ([]domain.PairExpenseDetail, error) {
	if userA == userB {
		return nil, errors.New("userA and userB must differ")
	}

	expenses, err := a.db.GetHouseholdExpenses(householdID)
	if err != nil {
		return nil, err
	}
	splits, err := a.db.GetHouseholdSplits(householdID)
	if err != nil {
		return nil, err
	}
	settlements, err := a.db.GetHouseholdSettlements(householdID)
	if err != nil {
		return nil, err
	}

	splitsByExpense := make(map[int64][]domain.Split)
	for _, s := range splits {
		splitsByExpense[s.ExpenseID] = append(splitsByExpense[s.ExpenseID], s)
	}

	var details []domain.PairExpenseDetail
	for _, exp := range expenses {
		if exp.PaidByUserID != userA && exp.PaidByUserID != userB {
			continue
		}
		expenseSplits := splitsByExpense[exp.ID]

		var aShare, bShare float64
		var aHas, bHas bool
		for _, s := range expenseSplits {
			if s.UserID == userA {
				aShare, aHas = s.Amount, true
			} else if s.UserID == userB {
				bShare, bHas = s.Amount, true
			}
		}
		if !aHas || !bHas {
			continue
		}

		if exp.PaidByUserID == userA {
			details = append(details, domain.PairExpenseDetail{
				ExpenseID:   exp.ID,
				Description: exp.Description,
				Date:        exp.Date,
				Amount:      math.Round(bShare*100) / 100,
				Direction:   domain.PairDirectionIPaidForThem,
			})
		} else {
			details = append(details, domain.PairExpenseDetail{
				ExpenseID:   exp.ID,
				Description: exp.Description,
				Date:        exp.Date,
				Amount:      math.Round(aShare*100) / 100,
				Direction:   domain.PairDirectionTheyPaidForMe,
			})
		}
	}

	for _, st := range settlements {
		switch {
		case st.FromUserID == userA && st.ToUserID == userB:
			details = append(details, domain.PairExpenseDetail{
				Description: "Settlement",
				Amount:      math.Round(st.Amount*100) / 100,
				Direction:   domain.PairDirectionISettled,
			})
		case st.FromUserID == userB && st.ToUserID == userA:
			details = append(details, domain.PairExpenseDetail{
				Description: "Settlement",
				Amount:      math.Round(st.Amount*100) / 100,
				Direction:   domain.PairDirectionTheySettled,
			})
		}
	}

	return details, nil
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

// GetAgingDebts returns per-pair outstanding debts whose oldest underlying
// expense is older than `threshold`, measured from `now`.
//
// For each ordered pair (debtor, creditor) we accumulate:
//   - net amount the debtor owes the creditor (across all expenses + settlements)
//   - the oldest CreatedAt among expenses involving both users
//
// A pair is "aging" iff net > 0 (strictly) AND now.Sub(oldest) > threshold.
// Settlements net out the balance but never extend the age — once you're
// even, the timer resets.
func (a *Application) GetAgingDebts(householdID int64, now time.Time, threshold time.Duration) ([]domain.AgingDebt, error) {
	expenses, err := a.db.GetHouseholdExpenses(householdID)
	if err != nil {
		return nil, err
	}
	splits, err := a.db.GetHouseholdSplits(householdID)
	if err != nil {
		return nil, err
	}
	settlements, err := a.db.GetHouseholdSettlements(householdID)
	if err != nil {
		return nil, err
	}

	splitsByExpense := make(map[int64][]domain.Split)
	for _, s := range splits {
		splitsByExpense[s.ExpenseID] = append(splitsByExpense[s.ExpenseID], s)
	}

	// Symmetric pair key: orderedKey(a, b) = (min(a,b), max(a,b)). We track a
	// signed net amount from `low` to `high` (positive = high owes low).
	type pairKey struct{ Low, High int64 }
	type pairAcc struct {
		Net    float64 // > 0 → High owes Low; < 0 → Low owes High
		Oldest time.Time
	}
	accs := make(map[pairKey]*pairAcc)

	keyFor := func(a, b int64) (pairKey, bool /* aIsLow */) {
		if a < b {
			return pairKey{a, b}, true
		}
		return pairKey{b, a}, false
	}

	touchOldest := func(p *pairAcc, t time.Time) {
		if p.Oldest.IsZero() || t.Before(p.Oldest) {
			p.Oldest = t
		}
	}

	for _, exp := range expenses {
		for _, s := range splitsByExpense[exp.ID] {
			if s.UserID == exp.PaidByUserID {
				continue // payer's own share — not a debt
			}
			k, payerIsLow := keyFor(exp.PaidByUserID, s.UserID)
			acc, ok := accs[k]
			if !ok {
				acc = &pairAcc{}
				accs[k] = acc
			}
			// payer is owed by s.UserID. If payer == Low, then High owes Low → +
			// If payer == High, then Low owes High → -
			if payerIsLow {
				acc.Net += s.Amount
			} else {
				acc.Net -= s.Amount
			}
			touchOldest(acc, exp.CreatedAt)
		}
	}

	for _, st := range settlements {
		k, fromIsLow := keyFor(st.FromUserID, st.ToUserID)
		acc, ok := accs[k]
		if !ok {
			// Settlement without a known pair — still record it.
			acc = &pairAcc{}
			accs[k] = acc
		}
		// A settlement reduces the net debt FROM the payer's side.
		// If From == Low (Low paid High → Low owed High → moves Net toward 0 from negative)
		//   Net += amount
		// If From == High (High paid Low → High owed Low → moves Net toward 0 from positive)
		//   Net -= amount
		if fromIsLow {
			acc.Net += st.Amount
		} else {
			acc.Net -= st.Amount
		}
	}

	const eps = 0.01
	var result []domain.AgingDebt
	for k, acc := range accs {
		if acc.Net > -eps && acc.Net < eps {
			continue
		}
		if acc.Oldest.IsZero() || now.Sub(acc.Oldest) <= threshold {
			continue
		}
		var debtor, creditor int64
		var amount float64
		if acc.Net > 0 {
			// High owes Low
			debtor, creditor = k.High, k.Low
			amount = acc.Net
		} else {
			// Low owes High
			debtor, creditor = k.Low, k.High
			amount = -acc.Net
		}
		result = append(result, domain.AgingDebt{
			DebtorUserID:    debtor,
			CreditorUserID:  creditor,
			Amount:          math.Round(amount*100) / 100,
			OldestExpenseAt: acc.Oldest,
		})
	}

	return result, nil
}
