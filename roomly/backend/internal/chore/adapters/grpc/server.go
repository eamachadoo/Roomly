package grpc

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/domain"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/ports"
	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/chore/v1"
)

// domainChoreToPb converts a domain Chore to its proto representation.
func domainChoreToPb(c domain.Chore) *pb.Chore {
	return &pb.Chore{
		Id:              c.ID,
		HouseholdId:     c.HouseholdID,
		Name:            c.Name,
		Description:     c.Description,
		Difficulty:      c.Difficulty,
		Frequency:       c.Frequency,
		TimesPerPeriod:  c.TimesPerPeriod,
		DurationMinutes: c.DurationMinutes,
		Icon:            c.Icon,
	}
}

// domainAssignmentToPb converts a domain ChoreAssignment to its proto representation.
func domainAssignmentToPb(a domain.ChoreAssignment) *pb.ChoreAssignment {
	day := ""
	if !a.Day.IsZero() {
		day = a.Day.Format("2006-01-02")
	}
	return &pb.ChoreAssignment{
		Id:               a.ID,
		ChoreId:          a.ChoreID,
		AssignedToUserId: a.AssignedToUserID,
		Week:             a.Week,
		Completed:        a.Completed,
		Day:              day,
	}
}

type Adapter struct {
	api ports.APIPort
	pb.UnimplementedChoreServiceServer
}

func NewAdapter(api ports.APIPort) *Adapter {
	return &Adapter{api: api}
}

func (a *Adapter) GetMySchedule(ctx context.Context, req *pb.GetMyScheduleRequest) (*pb.GetMyScheduleResponse, error) {
	s, err := a.api.GetMySchedule(req.UserId)
	if err != nil {
		return nil, err
	}
	freeSlotsJSON := ""
	if s != nil {
		raw, _ := json.Marshal(s.FreeSlots)
		freeSlotsJSON = string(raw)
	}
	return &pb.GetMyScheduleResponse{FreeSlotsJson: freeSlotsJSON}, nil
}

func (a *Adapter) SetUserAvailability(ctx context.Context, req *pb.SetUserAvailabilityRequest) (*pb.SetUserAvailabilityResponse, error) {
	slots := map[string][]int{}
	if req.Schedule.FreeSlotsJson != "" {
		if err := json.Unmarshal([]byte(req.Schedule.FreeSlotsJson), &slots); err != nil {
			return nil, err
		}
	}
	err := a.api.SetUserAvailability(&domain.UserSchedule{
		UserID:      req.Schedule.UserId,
		HouseholdID: req.Schedule.HouseholdId,
		FreeSlots:   slots,
	})
	if err != nil {
		return nil, err
	}
	return &pb.SetUserAvailabilityResponse{Success: true}, nil
}

func (a *Adapter) CreateChore(ctx context.Context, req *pb.CreateChoreRequest) (*pb.CreateChoreResponse, error) {
	chore, err := a.api.CreateChore(&domain.Chore{
		HouseholdID:    req.HouseholdId,
		Name:           req.Name,
		Description:    req.Description,
		Difficulty:     req.Difficulty,
		Frequency:      req.Frequency,
		TimesPerPeriod: req.TimesPerPeriod,
		Icon:           req.Icon,
	})
	if err != nil {
		return nil, err
	}

	return &pb.CreateChoreResponse{Chore: domainChoreToPb(*chore)}, nil
}

func (a *Adapter) GetHouseholdChores(ctx context.Context, req *pb.GetHouseholdChoresRequest) (*pb.GetHouseholdChoresResponse, error) {
	chores, err := a.api.GetHouseholdChores(req.HouseholdId)
	if err != nil {
		return nil, err
	}

	var pbChores []*pb.Chore
	for _, c := range chores {
		pbChores = append(pbChores, domainChoreToPb(c))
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
		pbAssignments = append(pbAssignments, domainAssignmentToPb(asgn))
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
	chore, err := a.api.UpdateChore(req.Id, req.HouseholdId, req.Name, req.Description, req.Difficulty, req.Frequency, req.TimesPerPeriod, req.Icon)
	if err != nil {
		return nil, err
	}
	return &pb.UpdateChoreResponse{Chore: domainChoreToPb(*chore)}, nil
}

func (a *Adapter) GenerateSchedule(ctx context.Context, req *pb.GenerateScheduleRequest) (*pb.GenerateScheduleResponse, error) {
	assignments, err := a.api.GenerateSchedule(req.HouseholdId, req.Week, req.MemberIds)
	if err != nil {
		return nil, err
	}

	var pbAssignments []*pb.ChoreAssignment
	for _, asgn := range assignments {
		pbAssignments = append(pbAssignments, domainAssignmentToPb(asgn))
	}

	return &pb.GenerateScheduleResponse{Assignments: pbAssignments}, nil
}

func (a *Adapter) GetOverdueAssignments(ctx context.Context, req *pb.GetOverdueAssignmentsRequest) (*pb.GetOverdueAssignmentsResponse, error) {
	before, err := time.Parse("2006-01-02", req.BeforeDay)
	if err != nil {
		return nil, fmt.Errorf("invalid before_day %q: %w", req.BeforeDay, err)
	}
	overdue, err := a.api.GetOverdueAssignments(req.HouseholdId, before)
	if err != nil {
		return nil, err
	}
	var pbOverdue []*pb.OverdueAssignment
	for _, o := range overdue {
		pbOverdue = append(pbOverdue, &pb.OverdueAssignment{
			Assignment: domainAssignmentToPb(o.Assignment),
			ChoreName:  o.ChoreName,
			Difficulty: o.Difficulty,
		})
	}
	return &pb.GetOverdueAssignmentsResponse{Overdue: pbOverdue}, nil
}

func (a *Adapter) GenerateMonthlySchedule(ctx context.Context, req *pb.GenerateMonthlyScheduleRequest) (*pb.GenerateMonthlyScheduleResponse, error) {
	assignments, err := a.api.GenerateMonthlySchedule(req.HouseholdId, int(req.Year), int(req.Month), req.MemberIds)
	if err != nil {
		return nil, err
	}

	var pbAssignments []*pb.ChoreAssignment
	for _, asgn := range assignments {
		pbAssignments = append(pbAssignments, domainAssignmentToPb(asgn))
	}

	return &pb.GenerateMonthlyScheduleResponse{Assignments: pbAssignments}, nil
}

func (a *Adapter) DeleteChore(ctx context.Context, req *pb.DeleteChoreRequest) (*pb.DeleteChoreResponse, error) {
	if err := a.api.DeleteChore(req.Id, req.HouseholdId); err != nil {
		return nil, err
	}
	return &pb.DeleteChoreResponse{Success: true}, nil
}

func (a *Adapter) SubmitFeedback(ctx context.Context, req *pb.SubmitFeedbackRequest) (*pb.SubmitFeedbackResponse, error) {
	if err := a.api.SubmitFeedback(req.ChoreId, req.UserId, req.Rating, req.DurationMinutes); err != nil {
		return nil, err
	}
	return &pb.SubmitFeedbackResponse{Success: true}, nil
}

func (a *Adapter) GetFairnessScores(ctx context.Context, req *pb.GetFairnessScoresRequest) (*pb.GetFairnessScoresResponse, error) {
	since, err := time.Parse("2006-01-02", req.SinceDay)
	if err != nil {
		return nil, fmt.Errorf("invalid since_day %q: %w", req.SinceDay, err)
	}
	scores, total, err := a.api.GetFairnessScores(req.HouseholdId, req.MemberIds, since)
	if err != nil {
		return nil, err
	}
	pbScores := make([]*pb.MemberFairness, 0, len(scores))
	for _, s := range scores {
		pbScores = append(pbScores, &pb.MemberFairness{
			UserId:              s.UserID,
			CompletedDifficulty: s.CompletedDuration, // proto field reused for duration
			CompletedCount:      s.CompletedCount,
			Share:               s.Share,
			FairShare:           s.FairShare,
			Ratio:               s.Ratio,
		})
	}
	return &pb.GetFairnessScoresResponse{
		Scores:          pbScores,
		TotalDifficulty: total,
		SinceDay:        req.SinceDay,
	}, nil
}
