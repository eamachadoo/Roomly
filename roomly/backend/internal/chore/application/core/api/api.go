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
	for _, s := range schedules {
		if !s.IsUnavailable {
			availableUsers = append(availableUsers, s.UserID)
		}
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

	for _, chore := range choresToAssign {
		// Find user with least score
		var selectedUser int64 = -1
		var minScore int32 = -1

		for _, uid := range availableUsers {
			score := userWorkload[uid]
			// Recency penalty
			if last, ok := lastAssignedTo[chore.ID]; ok && last == uid {
				score += chore.Difficulty * 2 // Penalty for doing the same chore again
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
				Week:             week,
				Completed:        false,
				CreatedAt:        time.Now(),
			})
			userWorkload[selectedUser] += chore.Difficulty
			lastAssignedTo[chore.ID] = selectedUser // Update for next iterations if any
		}
	}

	// 4. Save assignments — use the returned slice so IDs are populated.
	saved, err := a.db.SaveAssignments(assignments)
	if err != nil {
		return nil, err
	}

	return append(existingAssignments, saved...), nil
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
