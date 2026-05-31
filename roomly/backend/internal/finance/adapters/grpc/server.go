package grpc

import (
	"context"
	"fmt"
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/application/core/domain"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/finance/ports"
	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/finance/v1"
)

type Adapter struct {
	api ports.APIPort
	pb.UnimplementedFinanceServiceServer
}

func NewAdapter(api ports.APIPort) *Adapter {
	return &Adapter{api: api}
}

func (a *Adapter) LogExpense(ctx context.Context, req *pb.LogExpenseRequest) (*pb.LogExpenseResponse, error) {
	expense := &domain.Expense{
		HouseholdID:  req.HouseholdId,
		PaidByUserID: req.PaidByUserId,
		Amount:       req.Amount,
		Description:  req.Description,
		Date:         req.Date,
	}

	savedExpense, err := a.api.LogExpense(expense, req.SplitAmongUserIds)
	if err != nil {
		return nil, err
	}

	return &pb.LogExpenseResponse{
		Expense: &pb.Expense{
			Id:           savedExpense.ID,
			HouseholdId:  savedExpense.HouseholdID,
			PaidByUserId: savedExpense.PaidByUserID,
			Amount:       savedExpense.Amount,
			Description:  savedExpense.Description,
			Date:         savedExpense.Date,
		},
	}, nil
}

func (a *Adapter) GetHouseholdBalance(ctx context.Context, req *pb.GetHouseholdBalanceRequest) (*pb.GetHouseholdBalanceResponse, error) {
	balances, err := a.api.GetHouseholdBalance(req.HouseholdId)
	if err != nil {
		return nil, err
	}

	var pbBalances []*pb.Balance
	for _, b := range balances {
		pbBalances = append(pbBalances, &pb.Balance{
			UserId: b.UserID,
			Amount: b.Amount,
		})
	}

	return &pb.GetHouseholdBalanceResponse{Balances: pbBalances}, nil
}

func (a *Adapter) GetPairwiseBalances(ctx context.Context, req *pb.GetPairwiseBalancesRequest) (*pb.GetPairwiseBalancesResponse, error) {
	balances, err := a.api.GetPairwiseBalances(req.HouseholdId, req.UserId)
	if err != nil {
		return nil, err
	}
	var pbBalances []*pb.PairBalance
	for _, b := range balances {
		pbBalances = append(pbBalances, &pb.PairBalance{
			OtherUserId: b.OtherUserID,
			Amount:      b.Amount,
		})
	}
	return &pb.GetPairwiseBalancesResponse{Balances: pbBalances}, nil
}

func (a *Adapter) GetPairwiseBreakdown(ctx context.Context, req *pb.GetPairwiseBreakdownRequest) (*pb.GetPairwiseBreakdownResponse, error) {
	items, err := a.api.GetPairwiseBreakdown(req.HouseholdId, req.UserA, req.UserB)
	if err != nil {
		return nil, err
	}
	var pbItems []*pb.PairExpenseDetail
	for _, it := range items {
		pbItems = append(pbItems, &pb.PairExpenseDetail{
			ExpenseId:   it.ExpenseID,
			Description: it.Description,
			Date:        it.Date,
			Amount:      it.Amount,
			Direction:   it.Direction,
		})
	}
	return &pb.GetPairwiseBreakdownResponse{Items: pbItems}, nil
}

func (a *Adapter) AddPaymentMethod(ctx context.Context, req *pb.AddPaymentMethodRequest) (*pb.AddPaymentMethodResponse, error) {
	err := a.api.AddPaymentMethod(&domain.PaymentProfile{
		UserID:            req.Profile.UserId,
		PaymentMethod:     req.Profile.PaymentMethod,
		AccountIdentifier: req.Profile.AccountIdentifier,
	})

	if err != nil {
		return nil, err
	}

	return &pb.AddPaymentMethodResponse{Success: true}, nil
}

func (a *Adapter) SettleDebt(ctx context.Context, req *pb.SettleDebtRequest) (*pb.SettleDebtResponse, error) {
	err := a.api.SettleDebt(req.HouseholdId, req.FromUserId, req.ToUserId, req.Amount)
	if err != nil {
		return nil, err
	}

	return &pb.SettleDebtResponse{Success: true}, nil
}

func (a *Adapter) GetAgingDebts(ctx context.Context, req *pb.GetAgingDebtsRequest) (*pb.GetAgingDebtsResponse, error) {
	now, err := time.Parse(time.RFC3339, req.Now)
	if err != nil {
		return nil, fmt.Errorf("invalid now %q (want RFC3339): %w", req.Now, err)
	}
	threshold := time.Duration(req.ThresholdDays) * 24 * time.Hour
	debts, err := a.api.GetAgingDebts(req.HouseholdId, now, threshold)
	if err != nil {
		return nil, err
	}
	pbDebts := make([]*pb.AgingDebt, 0, len(debts))
	for _, d := range debts {
		pbDebts = append(pbDebts, &pb.AgingDebt{
			DebtorUserId:    d.DebtorUserID,
			CreditorUserId:  d.CreditorUserID,
			Amount:          d.Amount,
			OldestExpenseAt: d.OldestExpenseAt.UTC().Format(time.RFC3339),
		})
	}
	return &pb.GetAgingDebtsResponse{Debts: pbDebts}, nil
}
