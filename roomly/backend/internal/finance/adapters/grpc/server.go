package grpc

import (
	"context"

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

func (a *Adapter) GetUserDebts(ctx context.Context, req *pb.GetUserDebtsRequest) (*pb.GetUserDebtsResponse, error) {
	debts, err := a.api.GetUserDebts(req.HouseholdId, req.UserId)
	if err != nil {
		return nil, err
	}

	var pbDebts []*pb.Debt
	for _, d := range debts {
		pbDebts = append(pbDebts, &pb.Debt{
			FromUserId: d.FromUserID,
			ToUserId:   d.ToUserID,
			Amount:     d.Amount,
		})
	}

	return &pb.GetUserDebtsResponse{Debts: pbDebts}, nil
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
