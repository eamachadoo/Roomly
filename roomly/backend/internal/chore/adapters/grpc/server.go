package grpc

import (
	"context"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/domain"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/ports"
	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/chore/v1"
)

type Adapter struct {
	api ports.APIPort
	pb.UnimplementedChoreServiceServer
}

func NewAdapter(api ports.APIPort) *Adapter {
	return &Adapter{api: api}
}

func (a *Adapter) SetUserAvailability(ctx context.Context, req *pb.SetUserAvailabilityRequest) (*pb.SetUserAvailabilityResponse, error) {
	err := a.api.SetUserAvailability(&domain.UserSchedule{
		UserID:        req.Schedule.UserId,
		HouseholdID:   req.Schedule.HouseholdId,
		AvailableDays: req.Schedule.AvailableDays,
		IsUnavailable: req.Schedule.IsUnavailable,
	})

	if err != nil {
		return nil, err
	}

	return &pb.SetUserAvailabilityResponse{Success: true}, nil
}

func (a *Adapter) CreateChore(ctx context.Context, req *pb.CreateChoreRequest) (*pb.CreateChoreResponse, error) {
	chore, err := a.api.CreateChore(&domain.Chore{
		HouseholdID: req.HouseholdId,
		Name:        req.Name,
		Description: req.Description,
		Difficulty:  req.Difficulty,
	})
	if err != nil {
		return nil, err
	}

	return &pb.CreateChoreResponse{
		Chore: &pb.Chore{
			Id:          chore.ID,
			HouseholdId: chore.HouseholdID,
			Name:        chore.Name,
			Description: chore.Description,
			Difficulty:  chore.Difficulty,
		},
	}, nil
}

func (a *Adapter) GetHouseholdChores(ctx context.Context, req *pb.GetHouseholdChoresRequest) (*pb.GetHouseholdChoresResponse, error) {
	chores, err := a.api.GetHouseholdChores(req.HouseholdId)
	if err != nil {
		return nil, err
	}

	var pbChores []*pb.Chore
	for _, c := range chores {
		pbChores = append(pbChores, &pb.Chore{
			Id:          c.ID,
			HouseholdId: c.HouseholdID,
			Name:        c.Name,
			Description: c.Description,
			Difficulty:  c.Difficulty,
		})
	}

	return &pb.GetHouseholdChoresResponse{Chores: pbChores}, nil
}

func (a *Adapter) GetSchedule(ctx context.Context, req *pb.GetScheduleRequest) (*pb.GetScheduleResponse, error) {
	assignments, err := a.api.GetSchedule(req.HouseholdId, req.Week)
	if err != nil {
		return nil, err
	}

	var pbAssignments []*pb.ChoreAssignment
	for _, asgn := range assignments {
		pbAssignments = append(pbAssignments, &pb.ChoreAssignment{
			Id:               asgn.ID,
			ChoreId:          asgn.ChoreID,
			AssignedToUserId: asgn.AssignedToUserID,
			Week:             asgn.Week,
			Completed:        asgn.Completed,
		})
	}

	return &pb.GetScheduleResponse{Assignments: pbAssignments}, nil
}

func (a *Adapter) CompleteChore(ctx context.Context, req *pb.CompleteChoreRequest) (*pb.CompleteChoreResponse, error) {
	err := a.api.CompleteChore(req.AssignmentId, req.UserId)
	if err != nil {
		return nil, err
	}

	return &pb.CompleteChoreResponse{Success: true}, nil
}

func (a *Adapter) UncompleteChore(ctx context.Context, req *pb.UncompleteChoreRequest) (*pb.UncompleteChoreResponse, error) {
	err := a.api.UncompleteChore(req.AssignmentId, req.UserId)
	if err != nil {
		return nil, err
	}

	return &pb.UncompleteChoreResponse{Success: true}, nil
}

func (a *Adapter) UpdateChore(ctx context.Context, req *pb.UpdateChoreRequest) (*pb.UpdateChoreResponse, error) {
	chore, err := a.api.UpdateChore(req.Id, req.HouseholdId, req.Name, req.Description, req.Difficulty)
	if err != nil {
		return nil, err
	}
	return &pb.UpdateChoreResponse{Chore: &pb.Chore{
		Id:          chore.ID,
		HouseholdId: chore.HouseholdID,
		Name:        chore.Name,
		Description: chore.Description,
		Difficulty:  chore.Difficulty,
	}}, nil
}

func (a *Adapter) GenerateSchedule(ctx context.Context, req *pb.GenerateScheduleRequest) (*pb.GenerateScheduleResponse, error) {
	assignments, err := a.api.GenerateSchedule(req.HouseholdId, req.Week, req.MemberIds)
	if err != nil {
		return nil, err
	}

	var pbAssignments []*pb.ChoreAssignment
	for _, asgn := range assignments {
		pbAssignments = append(pbAssignments, &pb.ChoreAssignment{
			Id:               asgn.ID,
			ChoreId:          asgn.ChoreID,
			AssignedToUserId: asgn.AssignedToUserID,
			Week:             asgn.Week,
			Completed:        asgn.Completed,
		})
	}

	return &pb.GenerateScheduleResponse{Assignments: pbAssignments}, nil
}

func (a *Adapter) DeleteChore(ctx context.Context, req *pb.DeleteChoreRequest) (*pb.DeleteChoreResponse, error) {
	if err := a.api.DeleteChore(req.Id, req.HouseholdId); err != nil {
		return nil, err
	}
	return &pb.DeleteChoreResponse{Success: true}, nil
}
