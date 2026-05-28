package grpc_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/adapters/grpc"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/domain"
	pb "github.com/FEUP-LGP-2026/SC25/roomly/backend/proto/chore/v1"
)

type mockAPIPort struct {
	setAvailabilityErr error
	createChoreRes     *domain.Chore
	createChoreErr     error
	getChoresRes       []domain.Chore
	getChoresErr       error
	getScheduleRes     []domain.ChoreAssignment
	getScheduleErr     error
	completeChoreErr   error
}

func (m *mockAPIPort) SetUserAvailability(schedule *domain.UserSchedule) error {
	return m.setAvailabilityErr
}
func (m *mockAPIPort) CreateChore(chore *domain.Chore) (*domain.Chore, error) {
	return m.createChoreRes, m.createChoreErr
}
func (m *mockAPIPort) GetHouseholdChores(householdID int64) ([]domain.Chore, error) {
	return m.getChoresRes, m.getChoresErr
}
func (m *mockAPIPort) GetSchedule(householdID int64, week string) ([]domain.ChoreAssignment, error) {
	return m.getScheduleRes, m.getScheduleErr
}
func (m *mockAPIPort) GenerateSchedule(householdID int64, week string, fallbackUserIDs []int64) ([]domain.ChoreAssignment, error) {
	return nil, nil
}
func (m *mockAPIPort) UpdateChore(id int64, householdID int64, name, description string, difficulty int32, frequency string, timesPerPeriod int32) (*domain.Chore, error) {
	return nil, nil
}
func (m *mockAPIPort) DeleteChore(id int64, householdID int64) error { return nil }
func (m *mockAPIPort) CompleteChore(assignmentID int64, userID int64) error {
	return m.completeChoreErr
}
func (m *mockAPIPort) UncompleteChore(assignmentID int64, userID int64) error { return nil }
func (m *mockAPIPort) GenerateMonthlySchedule(householdID int64, year int, month int, fallbackUserIDs []int64) ([]domain.ChoreAssignment, error) {
	return nil, nil
}
func (m *mockAPIPort) GetOverdueAssignments(householdID int64, before time.Time) ([]domain.OverdueAssignment, error) {
	return nil, nil
}
func (m *mockAPIPort) SubmitFeedback(choreID int64, userID int64, rating int32, durationMinutes int32) error {
	return nil
}
func (m *mockAPIPort) GetFairnessScores(householdID int64, memberIDs []int64, since time.Time) ([]domain.MemberFairness, int32, error) {
	return nil, 0, nil
}

func TestCreateChore(t *testing.T) {
	mockAPI := &mockAPIPort{
		createChoreRes: &domain.Chore{
			ID:          1,
			HouseholdID: 1,
			Name:        "Dishes",
			Difficulty:  2,
		},
	}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.CreateChoreRequest{
		HouseholdId: 1,
		Name:        "Dishes",
		Difficulty:  2,
	}

	res, err := adapter.CreateChore(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Chore.Id != 1 || res.Chore.Name != "Dishes" {
		t.Errorf("unexpected response: %v", res.Chore)
	}

	// Test Error Case
	mockAPI.createChoreErr = errors.New("business rule error")
	_, err = adapter.CreateChore(context.Background(), req)
	if err == nil {
		t.Error("expected error but got nil")
	}
}

func TestGetHouseholdChores(t *testing.T) {
	mockAPI := &mockAPIPort{
		getChoresRes: []domain.Chore{
			{ID: 1, Name: "Dishes"},
		},
	}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.GetHouseholdChoresRequest{
		HouseholdId: 1,
	}

	res, err := adapter.GetHouseholdChores(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(res.Chores) != 1 || res.Chores[0].Id != 1 {
		t.Errorf("unexpected response: %v", res.Chores)
	}
}

func TestGetSchedule(t *testing.T) {
	mockAPI := &mockAPIPort{
		getScheduleRes: []domain.ChoreAssignment{
			{ID: 1, ChoreID: 1, AssignedToUserID: 101, Week: "2026-W15"},
		},
	}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.GetScheduleRequest{
		HouseholdId: 1,
		Week:        "2026-W15",
	}

	res, err := adapter.GetSchedule(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(res.Assignments) != 1 || res.Assignments[0].Id != 1 {
		t.Errorf("unexpected response: %v", res.Assignments)
	}
}

func TestSetUserAvailability(t *testing.T) {
	mockAPI := &mockAPIPort{}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.SetUserAvailabilityRequest{
		Schedule: &pb.UserSchedule{
			UserId:        101,
			HouseholdId:   1,
			FreeSlotsJson: `{"mon":[9,10],"wed":[14,15]}`,
		},
	}

	res, err := adapter.SetUserAvailability(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.Success {
		t.Error("expected success")
	}

	// Error
	mockAPI.setAvailabilityErr = errors.New("db error")
	_, err = adapter.SetUserAvailability(context.Background(), req)
	if err == nil {
		t.Error("expected error")
	}
}

func TestCompleteChore(t *testing.T) {
	mockAPI := &mockAPIPort{}
	adapter := grpc.NewAdapter(mockAPI)

	req := &pb.CompleteChoreRequest{
		AssignmentId: 1,
		UserId:       101,
	}

	res, err := adapter.CompleteChore(context.Background(), req)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.Success {
		t.Error("expected success")
	}

	// Error
	mockAPI.completeChoreErr = errors.New("not found")
	_, err = adapter.CompleteChore(context.Background(), req)
	if err == nil {
		t.Error("expected error")
	}
}
