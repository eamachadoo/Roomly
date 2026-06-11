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

func (a *Adapter) GetExpenses(ctx context.Context, req *pb.GetExpensesRequest) (*pb.GetExpensesResponse, error) {
	expenses, err := a.api.GetExpenses(req.HouseholdId)
	if err != nil {
		return nil, err
	}

	result := make([]*pb.ExpenseDetail, 0, len(expenses))
	for _, detail := range expenses {
		shares := make([]*pb.ExpenseShare, 0, len(detail.Shares))
		for _, share := range detail.Shares {
			shares = append(shares, &pb.ExpenseShare{
				UserId:     share.UserID,
				Amount:     share.Amount,
				PaidAmount: share.PaidAmount,
				Paid:       share.Paid,
			})
		}
		result = append(result, &pb.ExpenseDetail{
			Expense: &pb.Expense{
				Id:           detail.Expense.ID,
				HouseholdId:  detail.Expense.HouseholdID,
				PaidByUserId: detail.Expense.PaidByUserID,
				Amount:       detail.Expense.Amount,
				Description:  detail.Expense.Description,
				Date:         detail.Expense.Date,
			},
			Shares:    shares,
			FullyPaid: detail.FullyPaid,
		})
	}
	return &pb.GetExpensesResponse{Expenses: result}, nil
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

func (a *Adapter) SettleExpense(ctx context.Context, req *pb.SettleExpenseRequest) (*pb.SettleExpenseResponse, error) {
	if err := a.api.SettleExpense(req.HouseholdId, req.ExpenseId, req.UserId); err != nil {
		return nil, err
	}
	return &pb.SettleExpenseResponse{Success: true}, nil
}

func (a *Adapter) DeleteExpense(ctx context.Context, req *pb.DeleteExpenseRequest) (*pb.DeleteExpenseResponse, error) {
	if err := a.api.DeleteExpense(req.HouseholdId, req.ExpenseId, req.RequesterUserId); err != nil {
		return nil, err
	}
	return &pb.DeleteExpenseResponse{Success: true}, nil
}

func (a *Adapter) GetRentStatus(ctx context.Context, req *pb.GetRentStatusRequest) (*pb.GetRentStatusResponse, error) {
	status, err := a.api.GetRentStatus(req.HouseholdId, req.UserId, req.Period)
	if err != nil {
		return nil, err
	}
	return &pb.GetRentStatusResponse{Rent: rentStatusToProto(status)}, nil
}

func (a *Adapter) SetRentConfig(ctx context.Context, req *pb.SetRentConfigRequest) (*pb.SetRentConfigResponse, error) {
	status, err := a.api.SetRentConfig(req.HouseholdId, req.Amount, req.DueDay, req.Period)
	if err != nil {
		return nil, err
	}
	return &pb.SetRentConfigResponse{Rent: rentStatusToProto(status)}, nil
}

func (a *Adapter) MarkRentPaid(ctx context.Context, req *pb.MarkRentPaidRequest) (*pb.MarkRentPaidResponse, error) {
	if err := a.api.MarkRentPaid(req.HouseholdId, req.UserId, req.Period); err != nil {
		return nil, err
	}
	return &pb.MarkRentPaidResponse{Success: true}, nil
}

func rentStatusToProto(status *domain.RentStatus) *pb.RentStatus {
	return &pb.RentStatus{
		HouseholdId: status.HouseholdID,
		Amount:      status.Amount,
		DueDay:      status.DueDay,
		Period:      status.Period,
		Paid:        status.Paid,
	}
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
