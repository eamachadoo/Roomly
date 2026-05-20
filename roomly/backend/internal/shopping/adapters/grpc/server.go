package grpc

import (
	"context"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/shopping/application/core/domain"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/shopping/ports"
	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/shopping/v1"
)

type Adapter struct {
	pb.UnimplementedShoppingServiceServer
	app ports.APIPort
}

func NewAdapter(app ports.APIPort) *Adapter {
	return &Adapter{app: app}
}

func (a *Adapter) GetShoppingItems(ctx context.Context, req *pb.GetShoppingItemsRequest) (*pb.GetShoppingItemsResponse, error) {
	items, err := a.app.GetShoppingItems(req.HouseholdId)
	if err != nil {
		return nil, err
	}
	pbItems := make([]*pb.ShoppingItem, len(items))
	for i, it := range items {
		pbItems[i] = toProto(it)
	}
	return &pb.GetShoppingItemsResponse{Items: pbItems}, nil
}

func (a *Adapter) AddShoppingItem(ctx context.Context, req *pb.AddShoppingItemRequest) (*pb.AddShoppingItemResponse, error) {
	item := &domain.ShoppingItem{
		HouseholdID:   req.HouseholdId,
		Name:          req.Name,
		Quantity:      req.Quantity,
		AddedByUserID: req.AddedByUserId,
		IsPersonal:    req.IsPersonal,
	}
	res, err := a.app.AddShoppingItem(item)
	if err != nil {
		return nil, err
	}
	return &pb.AddShoppingItemResponse{Item: toProto(*res)}, nil
}

func (a *Adapter) CompleteShoppingItem(ctx context.Context, req *pb.CompleteShoppingItemRequest) (*pb.CompleteShoppingItemResponse, error) {
	if err := a.app.CompleteShoppingItem(req.ItemId); err != nil {
		return nil, err
	}
	return &pb.CompleteShoppingItemResponse{Success: true}, nil
}

func (a *Adapter) UncompleteShoppingItem(ctx context.Context, req *pb.UncompleteShoppingItemRequest) (*pb.UncompleteShoppingItemResponse, error) {
	if err := a.app.UncompleteShoppingItem(req.ItemId); err != nil {
		return nil, err
	}
	return &pb.UncompleteShoppingItemResponse{Success: true}, nil
}

func (a *Adapter) DeleteShoppingItem(ctx context.Context, req *pb.DeleteShoppingItemRequest) (*pb.DeleteShoppingItemResponse, error) {
	if err := a.app.DeleteShoppingItem(req.ItemId); err != nil {
		return nil, err
	}
	return &pb.DeleteShoppingItemResponse{Success: true}, nil
}

func toProto(it domain.ShoppingItem) *pb.ShoppingItem {
	return &pb.ShoppingItem{
		Id:              it.ID,
		HouseholdId:     it.HouseholdID,
		Name:            it.Name,
		Quantity:        it.Quantity,
		AddedByUserId:   it.AddedByUserID,
		IsPersonal:      it.IsPersonal,
		ClaimedByUserId: it.ClaimedByUserID,
		Completed:       it.Completed,
		CreatedAt:       it.CreatedAt.Unix(),
	}
}
