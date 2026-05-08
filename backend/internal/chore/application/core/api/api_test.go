package api_test

import (
	"testing"

	"github.com/roomly/backend/internal/chore/application/core/api"
	"github.com/roomly/backend/internal/chore/application/core/domain"
)

type mockDBPort struct {
	chores     []domain.Chore
	schedules  []domain.UserSchedule
	savedAsgns []domain.ChoreAssignment
}

func (m *mockDBPort) SaveUserSchedule(schedule *domain.UserSchedule) error { return nil }
func (m *mockDBPort) GetUserSchedules(householdID int64) ([]domain.UserSchedule, error) {
	return m.schedules, nil
}
func (m *mockDBPort) CreateChore(chore *domain.Chore) (*domain.Chore, error) { return nil, nil }
func (m *mockDBPort) GetHouseholdChores(householdID int64) ([]domain.Chore, error) {
	return m.chores, nil
}
func (m *mockDBPort) SaveAssignments(assignments []domain.ChoreAssignment) error {
	m.savedAsgns = assignments
	return nil
}
func (m *mockDBPort) GetAssignmentsByWeek(householdID int64, week string) ([]domain.ChoreAssignment, error) {
	return nil, nil
}
func (m *mockDBPort) CompleteChore(assignmentID int64, userID int64) error { return nil }

func TestGenerateSchedule(t *testing.T) {
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 2},
			{ID: 2, Difficulty: 3},
			{ID: 3, Difficulty: 5}, // difficult chore
			{ID: 4, Difficulty: 1},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, IsUnavailable: false},
			{UserID: 102, IsUnavailable: false},
		},
	}

	app := api.NewApplication(db)

	assignments, err := app.GenerateSchedule(1, "2026-W15")
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}

	if len(assignments) != 4 {
		t.Fatalf("expected 4 assignments, got %d", len(assignments))
	}

	// Verify assignments saved
	if len(db.savedAsgns) != 4 {
		t.Fatalf("expected 4 saved assignments, got %d", len(db.savedAsgns))
	}

	// Let's test the load distribution. Total difficulty = 2+3+5+1 = 11.
	// Since we have 2 users, ideally one gets ~5 and the other gets ~6.
	workloads := make(map[int64]int32)
	for _, asgn := range assignments {
		var diff int32
		for _, c := range db.chores {
			if c.ID == asgn.ChoreID {
				diff = c.Difficulty
				break
			}
		}
		workloads[asgn.AssignedToUserID] += diff
	}

	for uid, wl := range workloads {
		if wl > 8 || wl < 3 {
			t.Errorf("expected balanced workload, but user %d got workload %d", uid, wl)
		}
	}
}
