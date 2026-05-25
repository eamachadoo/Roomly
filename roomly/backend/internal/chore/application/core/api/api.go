package api

import (
	"errors"
	"fmt"
	"math/rand"
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/domain"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/ports"
)

type Application struct {
	db ports.DBPort
}

func NewApplication(db ports.DBPort) *Application {
	return &Application{
		db: db,
	}
}

func (a *Application) SetUserAvailability(schedule *domain.UserSchedule) error {
	err := a.db.SaveUserSchedule(schedule)
	if err != nil {
		return err
	}
	y, w := time.Now().ISOWeek()
	currentWeek := fmt.Sprintf("%d-W%02d", y, w)
	_, _ = a.GenerateSchedule(schedule.HouseholdID, currentWeek, nil)
	return nil
}

func (a *Application) CreateChore(chore *domain.Chore) (*domain.Chore, error) {
	if chore.Name == "" {
		return nil, errors.New("chore name cannot be empty")
	}
	if chore.Difficulty <= 0 {
		return nil, errors.New("chore difficulty must be strictly positive")
	}
	if err := validateFrequency(chore.Frequency, chore.TimesPerPeriod); err != nil {
		return nil, err
	}

	chore.CreatedAt = time.Now()
	res, err := a.db.CreateChore(chore)
	if err != nil {
		return nil, err
	}
	y, w := time.Now().ISOWeek()
	currentWeek := fmt.Sprintf("%d-W%02d", y, w)
	_, _ = a.GenerateSchedule(chore.HouseholdID, currentWeek, nil)
	return res, nil
}

func (a *Application) GetHouseholdChores(householdID int64) ([]domain.Chore, error) {
	return a.db.GetHouseholdChores(householdID)
}

func (a *Application) GetSchedule(householdID int64, week string) ([]domain.ChoreAssignment, error) {
	return a.db.GetAssignmentsByWeek(householdID, week)
}

// GenerateSchedule implements the rule-based allocation algorithm
func (a *Application) GenerateSchedule(householdID int64, week string, fallbackUserIDs []int64) ([]domain.ChoreAssignment, error) {
	// 0. Clear any existing uncompleted assignments for this week to avoid duplicates / redistribute
	_ = a.db.DeleteUncompletedAssignments(householdID, week)

	// 1. Get all chores for the household
	chores, err := a.db.GetHouseholdChores(householdID)
	if err != nil {
		return nil, err
	}
	if len(chores) == 0 {
		return []domain.ChoreAssignment{}, nil
	}

	// 2. Get all user schedules
	schedules, err := a.db.GetUserSchedules(householdID)
	if err != nil {
		return nil, err
	}

	// Filter out unavailable users
	var availableUsers []int64
	availableDaysByUser := make(map[int64]map[string]bool)
	for _, s := range schedules {
		if s.IsUnavailable {
			continue
		}
		availableUsers = append(availableUsers, s.UserID)
		set := make(map[string]bool, len(s.AvailableDays))
		for _, d := range s.AvailableDays {
			set[d] = true
		}
		availableDaysByUser[s.UserID] = set
	}

	// Fall back to provided member IDs when no schedules have been configured yet
	if len(availableUsers) == 0 {
		availableUsers = fallbackUserIDs
	}

	if len(availableUsers) == 0 {
		return nil, errors.New("no available users to assign chores")
	}

	// 2.5 Get past assignments for recency
	pastAssignments, _ := a.db.GetPastAssignments(householdID)
	// Map of chore_id -> user_id of who did it last
	lastAssignedTo := make(map[int64]int64)
	for _, asgn := range pastAssignments {
		if _, ok := lastAssignedTo[asgn.ChoreID]; !ok {
			lastAssignedTo[asgn.ChoreID] = asgn.AssignedToUserID
		}
	}

	// 2.6 Load per-user difficulty overrides: map[userID][choreID] -> difficulty
	allUCDs, _ := a.db.GetAllUserChoresDifficulty(householdID)
	userChoreDiff := make(map[int64]map[int64]int32) // [userID][choreID] -> difficulty
	for _, ucd := range allUCDs {
		if userChoreDiff[ucd.UserID] == nil {
			userChoreDiff[ucd.UserID] = make(map[int64]int32)
		}
		userChoreDiff[ucd.UserID][ucd.ChoreID] = ucd.Difficulty
	}

	// 3. Rule-based assignment (fair distribution based on difficulty + recency)
	var assignments []domain.ChoreAssignment
	userWorkload := make(map[int64]int32)
	for _, uid := range availableUsers {
		userWorkload[uid] = 0
	}

	// Recalculate workload based on already existing assignments for THIS week
	existingAssignments, _ := a.db.GetAssignmentsByWeek(householdID, week)
	for _, asgn := range existingAssignments {
		for _, ch := range chores {
			if ch.ID == asgn.ChoreID {
				userWorkload[asgn.AssignedToUserID] += ch.Difficulty
			}
		}
	}

	// Find chores that are NOT already assigned this week
	assignedChoreIDs := make(map[int64]bool)
	for _, asgn := range existingAssignments {
		assignedChoreIDs[asgn.ChoreID] = true
	}

	var choresToAssign []domain.Chore
	for _, ch := range chores {
		if !assignedChoreIDs[ch.ID] {
			choresToAssign = append(choresToAssign, ch)
		}
	}

	// Shuffle chores to randomize a bit before assigning
	rand.Seed(time.Now().UnixNano())
	rand.Shuffle(len(choresToAssign), func(i, j int) {
		choresToAssign[i], choresToAssign[j] = choresToAssign[j], choresToAssign[i]
	})

	weekMonday, err := mondayOfISOWeek(week)
	if err != nil {
		return nil, err
	}

	for _, chore := range choresToAssign {
		// Monthly chores are not part of weekly generation — handled separately.
		if chore.Frequency == domain.FrequencyMonthly {
			continue
		}

		occurrences := occurrencesPerWeek(chore)

		for i := 0; i < occurrences; i++ {
			dayIdx := spreadDayIndex(i, occurrences)
			targetDay := weekMonday.AddDate(0, 0, dayIdx)
			dayName := targetDay.Weekday().String()

			// Soft constraint: prefer users who listed this weekday as available.
			// A user with no AvailableDays configured is treated as "any day".
			var candidates []int64
			for _, uid := range availableUsers {
				days := availableDaysByUser[uid]
				if len(days) == 0 || days[dayName] {
					candidates = append(candidates, uid)
				}
			}
			if len(candidates) == 0 {
				candidates = availableUsers // fallback: least bad option
			}

			// Find user with least score, using per-user difficulty when available.
			var selectedUser int64 = -1
			var minScore int32 = -1
			for _, uid := range candidates {
				score := userWorkload[uid]
				diff := choreEffort(uid, chore, userChoreDiff)
				if last, ok := lastAssignedTo[chore.ID]; ok && last == uid {
					score += diff * 2
				}
				if selectedUser == -1 || score < minScore {
					selectedUser = uid
					minScore = score
				}
			}

			if selectedUser != -1 {
				assignments = append(assignments, domain.ChoreAssignment{
					ChoreID:          chore.ID,
					AssignedToUserID: selectedUser,
					Day:              targetDay,
					Week:             week,
					Completed:        false,
					CreatedAt:        time.Now(),
				})
				userWorkload[selectedUser] += choreEffort(selectedUser, chore, userChoreDiff)
				lastAssignedTo[chore.ID] = selectedUser
			}
		}
	}

	// 4. Save assignments — use the returned slice so IDs are populated.
	saved, err := a.db.SaveAssignments(assignments)
	if err != nil {
		return nil, err
	}

	return append(existingAssignments, saved...), nil
}

// GenerateMonthlySchedule creates one assignment per MONTHLY chore for the
// given year/month, choosing Day and assignee by workload + availability.
// Safe to call multiple times: clears uncompleted monthly assignments first.
func (a *Application) GenerateMonthlySchedule(householdID int64, year int, month int, fallbackUserIDs []int64) ([]domain.ChoreAssignment, error) {
	_ = a.db.DeleteUncompletedMonthlyAssignments(householdID, year, month)

	chores, err := a.db.GetHouseholdChores(householdID)
	if err != nil {
		return nil, err
	}

	schedules, err := a.db.GetUserSchedules(householdID)
	if err != nil {
		return nil, err
	}

	var availableUsers []int64
	for _, s := range schedules {
		if !s.IsUnavailable {
			availableUsers = append(availableUsers, s.UserID)
		}
	}
	if len(availableUsers) == 0 {
		availableUsers = fallbackUserIDs
	}
	if len(availableUsers) == 0 {
		return nil, errors.New("no available users to assign monthly chores")
	}

	pastAssignments, _ := a.db.GetPastAssignments(householdID)
	lastAssignedTo := make(map[int64]int64)
	for _, asgn := range pastAssignments {
		if _, ok := lastAssignedTo[asgn.ChoreID]; !ok {
			lastAssignedTo[asgn.ChoreID] = asgn.AssignedToUserID
		}
	}

	userWorkload := make(map[int64]int32)
	for _, uid := range availableUsers {
		userWorkload[uid] = 0
	}

	// Pick a mid-month Saturday as the preferred day for monthly chores.
	// If that falls outside the month (edge case), land on the 15th.
	preferredDay := time.Date(year, time.Month(month), 15, 0, 0, 0, 0, time.UTC)

	var assignments []domain.ChoreAssignment
	for _, chore := range chores {
		if chore.Frequency != domain.FrequencyMonthly {
			continue
		}

		var selectedUser int64 = -1
		var minScore int32 = -1
		for _, uid := range availableUsers {
			score := userWorkload[uid]
			if last, ok := lastAssignedTo[chore.ID]; ok && last == uid {
				score += chore.Difficulty * 2
			}
			if selectedUser == -1 || score < minScore {
				selectedUser = uid
				minScore = score
			}
		}

		if selectedUser != -1 {
			assignments = append(assignments, domain.ChoreAssignment{
				ChoreID:          chore.ID,
				AssignedToUserID: selectedUser,
				Day:              preferredDay,
				Week:             domain.WeekOf(preferredDay),
				Completed:        false,
				CreatedAt:        time.Now(),
			})
			userWorkload[selectedUser] += chore.Difficulty
			lastAssignedTo[chore.ID] = selectedUser
		}
	}

	saved, err := a.db.SaveAssignments(assignments)
	if err != nil {
		return nil, err
	}
	return saved, nil
}

func (a *Application) CompleteChore(assignmentID int64, userID int64) error {
	return a.db.CompleteChore(assignmentID, userID)
}

func (a *Application) UncompleteChore(assignmentID int64, userID int64) error {
	return a.db.UncompleteChore(assignmentID, userID)
}

func (a *Application) UpdateChore(id int64, householdID int64, name, description string, difficulty int32) (*domain.Chore, error) {
	if name == "" {
		return nil, errors.New("chore name cannot be empty")
	}
	if difficulty <= 0 {
		return nil, errors.New("chore difficulty must be strictly positive")
	}
	return a.db.UpdateChore(id, name, description, difficulty)
}

func (a *Application) DeleteChore(id int64, householdID int64) error {
	return a.db.DeleteChore(id)
}

// choreEffort returns the difficulty a specific user perceives for a chore,
// falling back to the global Chore.Difficulty when no personal override exists.
func choreEffort(userID int64, chore domain.Chore, userChoreDiff map[int64]map[int64]int32) int32 {
	if byChore, ok := userChoreDiff[userID]; ok {
		if d, ok := byChore[chore.ID]; ok {
			return d
		}
	}
	return chore.Difficulty
}

// occurrencesPerWeek returns how many assignments a chore generates in a single
// weekly cycle. DAILY chores always occur 7 times; WEEKLY honors TimesPerPeriod.
func occurrencesPerWeek(chore domain.Chore) int {
	if chore.Frequency == domain.FrequencyDaily {
		return 7
	}
	return int(chore.TimesPerPeriod)
}

// spreadDayIndex returns the weekday offset (0=Mon..6=Sun) for the i-th
// occurrence (of total) within the week, spreading them uniformly.
func spreadDayIndex(i, total int) int {
	if total <= 0 {
		return 0
	}
	return (i * 7) / total
}

// mondayOfISOWeek parses an ISO week key (e.g. "2026-W15") and returns the
// Monday of that week as a UTC time at 00:00.
func mondayOfISOWeek(week string) (time.Time, error) {
	var year, weekNum int
	if _, err := fmt.Sscanf(week, "%d-W%d", &year, &weekNum); err != nil {
		return time.Time{}, fmt.Errorf("invalid week key %q: %w", week, err)
	}
	// Jan 4th is always in ISO week 1; walk back to that week's Monday.
	jan4 := time.Date(year, time.January, 4, 0, 0, 0, 0, time.UTC)
	weekday := int(jan4.Weekday())
	if weekday == 0 {
		weekday = 7 // Sunday -> 7 so Monday is 1
	}
	mondayWeek1 := jan4.AddDate(0, 0, -(weekday - 1))
	return mondayWeek1.AddDate(0, 0, (weekNum-1)*7), nil
}

// GetOverdueAssignments returns assignments in the given household whose Day
// is strictly before `before` and that have not yet been marked complete.
// Caller is responsible for any further filtering (e.g. "only yesterday").
func (a *Application) GetOverdueAssignments(householdID int64, before time.Time) ([]domain.OverdueAssignment, error) {
	return a.db.GetOverdueAssignments(householdID, before)
}

func (a *Application) SetUserChoreDifficulty(ucd *domain.UserChoreDifficulty) error {
	if ucd.Difficulty < 1 || ucd.Difficulty > 5 {
		return errors.New("user difficulty must be between 1 and 5")
	}
	if ucd.EstimatedMinutes < 1 || ucd.EstimatedMinutes > 480 {
		return errors.New("estimated minutes must be between 1 and 480")
	}
	return a.db.SetUserChoreDifficulty(ucd)
}

func (a *Application) GetUserChoresDifficulty(userID, householdID int64) ([]domain.UserChoreDifficulty, error) {
	return a.db.GetUserChoresDifficulty(userID, householdID)
}

func validateFrequency(frequency string, timesPerPeriod int32) error {
	switch frequency {
	case domain.FrequencyDaily:
		if timesPerPeriod != 1 {
			return errors.New("DAILY frequency must have times_per_period = 1")
		}
	case domain.FrequencyWeekly:
		if timesPerPeriod < 1 || timesPerPeriod > 7 {
			return errors.New("WEEKLY frequency must have times_per_period between 1 and 7")
		}
	case domain.FrequencyMonthly:
		if timesPerPeriod != 1 {
			return errors.New("MONTHLY frequency must have times_per_period = 1")
		}
	default:
		return fmt.Errorf("invalid frequency %q (allowed: DAILY, WEEKLY, MONTHLY)", frequency)
	}
	return nil
}
