package api_test

import (
	"testing"
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/api"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/domain"
)

type mockDBPort struct {
	chores             []domain.Chore
	schedules          []domain.UserSchedule
	savedAsgns         []domain.ChoreAssignment
	existingMonthly    []domain.ChoreAssignment
	userDifficulties   []domain.UserChoreDifficulty
	overdueAssignments []domain.OverdueAssignment
}

func (m *mockDBPort) SaveUserSchedule(schedule *domain.UserSchedule) error { return nil }
func (m *mockDBPort) GetUserSchedules(householdID int64, memberIDs []int64) ([]domain.UserSchedule, error) {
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
func (m *mockDBPort) GetAssignmentsByMonth(householdID int64, year int, month int) ([]domain.ChoreAssignment, error) {
	return m.existingMonthly, nil
}
func (m *mockDBPort) GetPastAssignments(householdID int64) ([]domain.ChoreAssignment, error) {
	return nil, nil
}
func (m *mockDBPort) DeleteUncompletedAssignments(householdID int64, week string) error {
	return nil
}
func (m *mockDBPort) DeleteUncompletedMonthlyAssignments(householdID int64, year int, month int) error {
	m.existingMonthly = nil
	return nil
}
func (m *mockDBPort) CompleteChore(assignmentID int64, userID int64) error { return nil }
func (m *mockDBPort) UncompleteChore(assignmentID int64, userID int64) error { return nil }
func (m *mockDBPort) UpdateChore(id int64, name, description string, difficulty int32, frequency string, timesPerPeriod int32) (*domain.Chore, error) {
	return nil, nil
}
func (m *mockDBPort) DeleteChore(id int64) error { return nil }
func (m *mockDBPort) SetUserChoreDifficulty(ucd *domain.UserChoreDifficulty) error { return nil }
func (m *mockDBPort) GetUserChoresDifficulty(userID, householdID int64) ([]domain.UserChoreDifficulty, error) {
	return nil, nil
}
func (m *mockDBPort) GetAllUserChoresDifficulty(householdID int64) ([]domain.UserChoreDifficulty, error) {
	return m.userDifficulties, nil
}
func (m *mockDBPort) GetOverdueAssignments(householdID int64, before time.Time) ([]domain.OverdueAssignment, error) {
	return m.overdueAssignments, nil
}

func TestGenerateSchedule(t *testing.T) {
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 2, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
			{ID: 2, Difficulty: 3, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
			{ID: 3, Difficulty: 5, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1}, // difficult chore
			{ID: 4, Difficulty: 1, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, FreeSlots: map[string][]int{}},
			{UserID: 102, FreeSlots: map[string][]int{}},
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
			{UserID: 101, FreeSlots: map[string][]int{}},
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

func TestGenerateSchedule_NoSchedulesAndNoFallback(t *testing.T) {
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 2, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
		},
		schedules: []domain.UserSchedule{}, // no schedules, no fallback IDs
	}

	app := api.NewApplication(db)

	_, err := app.GenerateSchedule(1, "2026-W15", nil)
	if err == nil {
		t.Fatal("expected error when no users are available and no fallback IDs, got nil")
	}
}

func TestGenerateSchedule_SingleUser(t *testing.T) {
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 2, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
			{ID: 2, Difficulty: 3, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, FreeSlots: map[string][]int{}},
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

func TestGenerateSchedule_WeeklyOnceHasDayInThatWeek(t *testing.T) {
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 2, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, FreeSlots: map[string][]int{}},
		},
	}

	app := api.NewApplication(db)
	week := "2026-W15"
	assignments, err := app.GenerateSchedule(1, week, nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(assignments) != 1 {
		t.Fatalf("expected 1 assignment, got %d", len(assignments))
	}
	if assignments[0].Day.IsZero() {
		t.Fatalf("assignment Day must be set, got zero time")
	}
	if got := domain.WeekOf(assignments[0].Day); got != week {
		t.Errorf("assignment Day %v belongs to week %q, want %q", assignments[0].Day, got, week)
	}
}

func TestGenerateSchedule_WeeklyThreeTimesSpreadsDays(t *testing.T) {
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 1, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 3},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, FreeSlots: map[string][]int{}},
		},
	}

	app := api.NewApplication(db)
	week := "2026-W15"
	assignments, err := app.GenerateSchedule(1, week, nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(assignments) != 3 {
		t.Fatalf("expected 3 assignments for WEEKLY/3x, got %d", len(assignments))
	}

	// Collect distinct days (Monday=0..Sunday=6) and verify they are not all consecutive.
	days := map[int]struct{}{}
	for _, a := range assignments {
		d := int(a.Day.Weekday())
		if d == 0 {
			d = 7
		}
		days[d-1] = struct{}{} // 0..6
	}
	if len(days) != 3 {
		t.Fatalf("expected 3 distinct days, got %d (days=%v)", len(days), days)
	}

	// Spread invariant: the gap between min and max day index >= 3 (so not Mon/Tue/Wed cluster).
	min, max := 7, -1
	for d := range days {
		if d < min {
			min = d
		}
		if d > max {
			max = d
		}
	}
	if max-min < 3 {
		t.Errorf("expected days to be spread across the week, got days span %d..%d", min, max)
	}
}

func TestGenerateSchedule_DailyCoversAllSevenDays(t *testing.T) {
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 1, Frequency: domain.FrequencyDaily, TimesPerPeriod: 1},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, FreeSlots: map[string][]int{}},
			{UserID: 102, FreeSlots: map[string][]int{}},
		},
	}

	app := api.NewApplication(db)
	week := "2026-W15"
	assignments, err := app.GenerateSchedule(1, week, nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(assignments) != 7 {
		t.Fatalf("expected 7 assignments for DAILY chore, got %d", len(assignments))
	}

	seen := map[int]bool{}
	for _, a := range assignments {
		d := int(a.Day.Weekday())
		if d == 0 {
			d = 7 // Sunday -> 7 so Monday=1 .. Sunday=7
		}
		seen[d] = true
	}
	for d := 1; d <= 7; d++ {
		if !seen[d] {
			t.Errorf("expected DAILY to cover weekday %d, missing", d)
		}
	}
}

func TestGenerateSchedule_MonthlyIgnoredByWeeklyGeneration(t *testing.T) {
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 2, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
			{ID: 2, Difficulty: 5, Frequency: domain.FrequencyMonthly, TimesPerPeriod: 1},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, FreeSlots: map[string][]int{}},
		},
	}

	app := api.NewApplication(db)
	assignments, err := app.GenerateSchedule(1, "2026-W15", nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(assignments) != 1 {
		t.Fatalf("expected only 1 assignment (weekly chore), got %d", len(assignments))
	}
	if assignments[0].ChoreID != 1 {
		t.Errorf("expected weekly chore ID 1 to be assigned, got chore ID %d", assignments[0].ChoreID)
	}
}

func TestGenerateSchedule_PrefersUserAvailableOnThatDay(t *testing.T) {
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 1, Frequency: domain.FrequencyDaily, TimesPerPeriod: 1},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, FreeSlots: map[string][]int{"mon": {9}, "tue": {9}, "wed": {9}, "thu": {9}, "fri": {9}}},
			{UserID: 102, FreeSlots: map[string][]int{"sat": {10}, "sun": {10}}},
		},
	}

	app := api.NewApplication(db)
	assignments, err := app.GenerateSchedule(1, "2026-W15", nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(assignments) != 7 {
		t.Fatalf("expected 7 assignments, got %d", len(assignments))
	}

	for _, a := range assignments {
		d := a.Day.Weekday()
		switch d {
		case time.Saturday, time.Sunday:
			if a.AssignedToUserID != 102 {
				t.Errorf("weekend day %v should go to user 102 (only one available), got user %d", d, a.AssignedToUserID)
			}
		default:
			if a.AssignedToUserID != 101 {
				t.Errorf("weekday %v should go to user 101 (only one available), got user %d", d, a.AssignedToUserID)
			}
		}
	}
}

func TestGenerateSchedule_RespectsUnavailableDays(t *testing.T) {
	// User 101 only available on Monday — DAILY chore should only be assigned on that day.
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 1, Frequency: domain.FrequencyDaily, TimesPerPeriod: 1},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, FreeSlots: map[string][]int{"mon": {9, 10}}},
		},
	}

	app := api.NewApplication(db)
	assignments, err := app.GenerateSchedule(1, "2026-W15", nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	// Only 1 assignment (Monday) — unavailable days must not receive chores.
	if len(assignments) != 1 {
		t.Fatalf("expected 1 assignment (availability only on Monday), got %d", len(assignments))
	}
	if assignments[0].Day.Weekday() != time.Monday {
		t.Errorf("expected assignment on Monday, got %v", assignments[0].Day.Weekday())
	}
	if assignments[0].AssignedToUserID != 101 {
		t.Errorf("expected user 101, got %d", assignments[0].AssignedToUserID)
	}
}

// --- GenerateMonthlySchedule tests ---

func TestGenerateMonthlySchedule_MonthlyChoreGetsOneAssignment(t *testing.T) {
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 2, Frequency: domain.FrequencyMonthly, TimesPerPeriod: 1},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, FreeSlots: map[string][]int{}},
		},
	}

	app := api.NewApplication(db)
	assignments, err := app.GenerateMonthlySchedule(1, 2026, 5, nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(assignments) != 1 {
		t.Fatalf("expected 1 assignment for MONTHLY chore, got %d", len(assignments))
	}
	a := assignments[0]
	if a.Day.IsZero() {
		t.Fatal("assignment Day must be set")
	}
	if a.Day.Year() != 2026 || int(a.Day.Month()) != 5 {
		t.Errorf("expected Day in 2026-05, got %v", a.Day)
	}
	if a.AssignedToUserID != 101 {
		t.Errorf("expected user 101, got %d", a.AssignedToUserID)
	}
}

func TestGenerateMonthlySchedule_IdempotentWithinSameMonth(t *testing.T) {
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 2, Frequency: domain.FrequencyMonthly, TimesPerPeriod: 1},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, FreeSlots: map[string][]int{}},
		},
	}

	app := api.NewApplication(db)
	first, err := app.GenerateMonthlySchedule(1, 2026, 5, nil)
	if err != nil {
		t.Fatalf("first call error: %v", err)
	}
	// Simulate stored assignments being returned on second call
	db.existingMonthly = first
	second, err := app.GenerateMonthlySchedule(1, 2026, 5, nil)
	if err != nil {
		t.Fatalf("second call error: %v", err)
	}
	if len(second) != 1 {
		t.Fatalf("expected 1 assignment after idempotent regeneration, got %d", len(second))
	}
}

func TestGenerateMonthlySchedule_IgnoresWeeklyAndDailyChores(t *testing.T) {
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 2, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
			{ID: 2, Difficulty: 3, Frequency: domain.FrequencyDaily, TimesPerPeriod: 1},
			{ID: 3, Difficulty: 1, Frequency: domain.FrequencyMonthly, TimesPerPeriod: 1},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, FreeSlots: map[string][]int{}},
		},
	}

	app := api.NewApplication(db)
	assignments, err := app.GenerateMonthlySchedule(1, 2026, 5, nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(assignments) != 1 {
		t.Fatalf("expected only 1 assignment (monthly chore only), got %d", len(assignments))
	}
	if assignments[0].ChoreID != 3 {
		t.Errorf("expected monthly chore ID 3, got %d", assignments[0].ChoreID)
	}
}

// --- GetOverdueAssignments tests ---

func TestGetOverdueAssignments_EmptyWhenNothingOverdue(t *testing.T) {
	db := &mockDBPort{}
	app := api.NewApplication(db)

	overdue, err := app.GetOverdueAssignments(1, time.Date(2026, 5, 24, 0, 0, 0, 0, time.UTC))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(overdue) != 0 {
		t.Errorf("expected 0 overdue, got %d", len(overdue))
	}
}

func TestGetOverdueAssignments_PassesThroughFromDB(t *testing.T) {
	yesterday := time.Date(2026, 5, 23, 0, 0, 0, 0, time.UTC)
	db := &mockDBPort{
		overdueAssignments: []domain.OverdueAssignment{
			{
				Assignment: domain.ChoreAssignment{ID: 10, ChoreID: 1, AssignedToUserID: 101, Day: yesterday, Completed: false},
				ChoreName:  "Take out trash",
				Difficulty: 2,
			},
			{
				Assignment: domain.ChoreAssignment{ID: 11, ChoreID: 2, AssignedToUserID: 102, Day: yesterday, Completed: false},
				ChoreName:  "Vacuum",
				Difficulty: 4,
			},
		},
	}
	app := api.NewApplication(db)

	overdue, err := app.GetOverdueAssignments(1, time.Date(2026, 5, 24, 0, 0, 0, 0, time.UTC))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(overdue) != 2 {
		t.Fatalf("expected 2 overdue, got %d", len(overdue))
	}
	if overdue[0].ChoreName != "Take out trash" || overdue[0].Difficulty != 2 {
		t.Errorf("expected first item to carry chore metadata, got %+v", overdue[0])
	}
	if overdue[1].Assignment.AssignedToUserID != 102 {
		t.Errorf("expected second assignment to user 102, got %d", overdue[1].Assignment.AssignedToUserID)
	}
}

// --- GenerateSchedule with per-user difficulty ---

func TestGenerateSchedule_UsesUserDifficultyForWorkload(t *testing.T) {
	// Chore has global difficulty 3.
	// User 101 finds it easy (personal difficulty 1).
	// User 102 finds it hard (personal difficulty 5).
	// With 4 chores of global difficulty 3, the algorithm should balance
	// perceived workload: user 101 gets more assignments because each costs less.
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 3, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
			{ID: 2, Difficulty: 3, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
			{ID: 3, Difficulty: 3, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
			{ID: 4, Difficulty: 3, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, IsUnavailable: false},
			{UserID: 102, IsUnavailable: false},
		},
		userDifficulties: []domain.UserChoreDifficulty{
			{UserID: 101, ChoreID: 1, Difficulty: 1, EstimatedMinutes: 5},
			{UserID: 101, ChoreID: 2, Difficulty: 1, EstimatedMinutes: 5},
			{UserID: 101, ChoreID: 3, Difficulty: 1, EstimatedMinutes: 5},
			{UserID: 101, ChoreID: 4, Difficulty: 1, EstimatedMinutes: 5},
			{UserID: 102, ChoreID: 1, Difficulty: 5, EstimatedMinutes: 60},
			{UserID: 102, ChoreID: 2, Difficulty: 5, EstimatedMinutes: 60},
			{UserID: 102, ChoreID: 3, Difficulty: 5, EstimatedMinutes: 60},
			{UserID: 102, ChoreID: 4, Difficulty: 5, EstimatedMinutes: 60},
		},
	}

	app := api.NewApplication(db)
	assignments, err := app.GenerateSchedule(1, "2026-W15", nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(assignments) != 4 {
		t.Fatalf("expected 4 assignments, got %d", len(assignments))
	}

	count := map[int64]int{}
	for _, a := range assignments {
		count[a.AssignedToUserID]++
	}
	// User 101 perceives each chore as cost 1, user 102 as cost 5.
	// Algorithm should give more to 101 to balance perceived workload.
	if count[101] <= count[102] {
		t.Errorf("expected user 101 (low personal difficulty) to get more assignments than user 102; got 101:%d 102:%d", count[101], count[102])
	}
}

func TestGenerateSchedule_FallsBackToGlobalDifficultyWhenNoUserDifficulty(t *testing.T) {
	// Neither user has a personal difficulty set — algorithm should still work
	// using Chore.Difficulty for workload balancing.
	db := &mockDBPort{
		chores: []domain.Chore{
			{ID: 1, Difficulty: 2, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
			{ID: 2, Difficulty: 3, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
		},
		schedules: []domain.UserSchedule{
			{UserID: 101, IsUnavailable: false},
			{UserID: 102, IsUnavailable: false},
		},
		// userDifficulties is empty — no personal overrides
	}

	app := api.NewApplication(db)
	assignments, err := app.GenerateSchedule(1, "2026-W15", nil)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(assignments) != 2 {
		t.Fatalf("expected 2 assignments, got %d", len(assignments))
	}
}

// --- SetUserChoreDifficulty tests ---

func TestSetUserChoreDifficulty_Validation(t *testing.T) {
	db := &mockDBPort{}
	app := api.NewApplication(db)

	tests := []struct {
		name    string
		ucd     domain.UserChoreDifficulty
		wantErr bool
	}{
		{
			name:    "Valid",
			ucd:     domain.UserChoreDifficulty{UserID: 1, ChoreID: 1, Difficulty: 3, EstimatedMinutes: 30},
			wantErr: false,
		},
		{
			name:    "Difficulty zero",
			ucd:     domain.UserChoreDifficulty{UserID: 1, ChoreID: 1, Difficulty: 0, EstimatedMinutes: 30},
			wantErr: true,
		},
		{
			name:    "Difficulty negative",
			ucd:     domain.UserChoreDifficulty{UserID: 1, ChoreID: 1, Difficulty: -1, EstimatedMinutes: 30},
			wantErr: true,
		},
		{
			name:    "Difficulty above 5",
			ucd:     domain.UserChoreDifficulty{UserID: 1, ChoreID: 1, Difficulty: 6, EstimatedMinutes: 30},
			wantErr: true,
		},
		{
			name:    "EstimatedMinutes zero",
			ucd:     domain.UserChoreDifficulty{UserID: 1, ChoreID: 1, Difficulty: 3, EstimatedMinutes: 0},
			wantErr: true,
		},
		{
			name:    "EstimatedMinutes negative",
			ucd:     domain.UserChoreDifficulty{UserID: 1, ChoreID: 1, Difficulty: 3, EstimatedMinutes: -5},
			wantErr: true,
		},
		{
			name:    "EstimatedMinutes above 480",
			ucd:     domain.UserChoreDifficulty{UserID: 1, ChoreID: 1, Difficulty: 3, EstimatedMinutes: 481},
			wantErr: true,
		},
		{
			name:    "Boundary difficulty 1",
			ucd:     domain.UserChoreDifficulty{UserID: 1, ChoreID: 1, Difficulty: 1, EstimatedMinutes: 1},
			wantErr: false,
		},
		{
			name:    "Boundary difficulty 5 minutes 480",
			ucd:     domain.UserChoreDifficulty{UserID: 1, ChoreID: 1, Difficulty: 5, EstimatedMinutes: 480},
			wantErr: false,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := app.SetUserChoreDifficulty(&tt.ucd)
			if (err != nil) != tt.wantErr {
				t.Errorf("SetUserChoreDifficulty() error = %v, wantErr %v", err, tt.wantErr)
			}
		})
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
			chore:   domain.Chore{Name: "", Difficulty: 3, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
			wantErr: true,
		},
		{
			name:    "Negative Difficulty",
			chore:   domain.Chore{Name: "Clean", Difficulty: -1, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
			wantErr: true,
		},
		{
			name:    "Zero Difficulty",
			chore:   domain.Chore{Name: "Clean", Difficulty: 0, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
			wantErr: true,
		},
		{
			name:    "Valid Chore",
			chore:   domain.Chore{Name: "Clean", Difficulty: 3, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 1},
			wantErr: false,
		},
		{
			name:    "Empty Frequency",
			chore:   domain.Chore{Name: "Clean", Difficulty: 3, Frequency: "", TimesPerPeriod: 1},
			wantErr: true,
		},
		{
			name:    "Invalid Frequency",
			chore:   domain.Chore{Name: "Clean", Difficulty: 3, Frequency: "YEARLY", TimesPerPeriod: 1},
			wantErr: true,
		},
		{
			name:    "DAILY with TimesPerPeriod != 1",
			chore:   domain.Chore{Name: "Clean", Difficulty: 3, Frequency: domain.FrequencyDaily, TimesPerPeriod: 2},
			wantErr: true,
		},
		{
			name:    "WEEKLY with TimesPerPeriod 0",
			chore:   domain.Chore{Name: "Clean", Difficulty: 3, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 0},
			wantErr: true,
		},
		{
			name:    "WEEKLY with TimesPerPeriod > 7",
			chore:   domain.Chore{Name: "Clean", Difficulty: 3, Frequency: domain.FrequencyWeekly, TimesPerPeriod: 8},
			wantErr: true,
		},
		{
			name:    "MONTHLY valid",
			chore:   domain.Chore{Name: "Clean", Difficulty: 3, Frequency: domain.FrequencyMonthly, TimesPerPeriod: 1},
			wantErr: false,
		},
		{
			name:    "MONTHLY with TimesPerPeriod != 1",
			chore:   domain.Chore{Name: "Clean", Difficulty: 3, Frequency: domain.FrequencyMonthly, TimesPerPeriod: 2},
			wantErr: true,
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
