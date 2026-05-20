package api_test

import (
	"testing"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/api"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/domain"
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
func (m *mockDBPort) CreateChore(chore *domain.Chore) (*domain.Chore, error) { return chore, nil }
func (m *mockDBPort) GetHouseholdChores(householdID int64) ([]domain.Chore, error) {
	return m.chores, nil
}
func (m *mockDBPort) SaveAssignments(assignments []domain.ChoreAssignment) ([]domain.ChoreAssignment, error) {
	for i := range assignments {
		assignments[i].ID = int64(i + 1) // simulate auto-increment IDs
	}
	m.savedAsgns = assignments
	return assignments, nil
}
func (m *mockDBPort) GetAssignmentsByWeek(householdID int64, week string) ([]domain.ChoreAssignment, error) {
	return nil, nil
}
func (m *mockDBPort) GetPastAssignments(householdID int64) ([]domain.ChoreAssignment, error) {
	return nil, nil
}
func (m *mockDBPort) DeleteUncompletedAssignments(householdID int64, week string) error {
	return nil
}
func (m *mockDBPort) CompleteChore(assignmentID int64, userID int64) error { return nil }
func (m *mockDBPort) UncompleteChore(assignmentID int64, userID int64) error { return nil }
func (m *mockDBPort) UpdateChore(id int64, name, description string, difficulty int32) (*domain.Chore, error) {
	return nil, nil
}
func (m *mockDBPort) DeleteChore(id int64) error { return nil }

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

	assignments, err := app.GenerateSchedule(1, "2026-W15", nil)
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

func TestGenerateSchedule_NoChores(t *testing.T) {
	db := &mockDBPort{
		chores: []domain.Chore{},
		schedules: []domain.UserSchedule{
			{UserID: 101, IsUnavailable: false},
		},
	}

	app := api.NewApplication(db)

	assignments, err := app.GenerateSchedule(1, "2026-W15", nil)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if len(assignments) != 0 {
		t.Errorf("expected 0 assignments for empty chore list, got %d", len(assignments))
	}
}

func TestGenerateSchedule_AllUsersUnavailable(t *testing.T) {
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 2},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, IsUnavailable: true},
			{UserID: 102, IsUnavailable: true},
		},
	}

	app := api.NewApplication(db)

	_, err := app.GenerateSchedule(1, "2026-W15", nil)
	if err == nil {
		t.Fatal("expected error when all users are unavailable, got nil")
	}
}

func TestGenerateSchedule_SingleUser(t *testing.T) {
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 2},
			{ID: 2, Difficulty: 3},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, IsUnavailable: false},
		},
	}

	app := api.NewApplication(db)

	assignments, err := app.GenerateSchedule(1, "2026-W15", nil)
	if err != nil {
		t.Fatalf("expected no error, got %v", err)
	}

	// All chores should go to the single user
	for _, asgn := range assignments {
		if asgn.AssignedToUserID != 101 {
			t.Errorf("expected all chores assigned to user 101, got user %d", asgn.AssignedToUserID)
		}
	}
}

func TestCreateChore_Validation(t *testing.T) {
	db := &mockDBPort{}
	app := api.NewApplication(db)

	tests := []struct {
		name    string
		chore   domain.Chore
		wantErr bool
	}{
		{
			name:    "Empty Name",
			chore:   domain.Chore{Name: "", Difficulty: 3},
			wantErr: true,
		},
		{
			name:    "Negative Difficulty",
			chore:   domain.Chore{Name: "Clean", Difficulty: -1},
			wantErr: true,
		},
		{
			name:    "Zero Difficulty",
			chore:   domain.Chore{Name: "Clean", Difficulty: 0},
			wantErr: true,
		},
		{
			name:    "Valid Chore",
			chore:   domain.Chore{Name: "Clean", Difficulty: 3},
			wantErr: false,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := app.CreateChore(&tt.chore)
			if (err != nil) != tt.wantErr {
				t.Errorf("CreateChore() error = %v, wantErr %v", err, tt.wantErr)
			}
		})
	}
}
