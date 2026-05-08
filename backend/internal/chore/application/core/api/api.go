package api

import (
	"errors"
	"math/rand"
	"time"

	"github.com/roomly/backend/internal/chore/application/core/domain"
	"github.com/roomly/backend/internal/chore/ports"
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
	return a.db.SaveUserSchedule(schedule)
}

func (a *Application) CreateChore(chore *domain.Chore) (*domain.Chore, error) {
	chore.CreatedAt = time.Now()
	return a.db.CreateChore(chore)
}

func (a *Application) GetHouseholdChores(householdID int64) ([]domain.Chore, error) {
	return a.db.GetHouseholdChores(householdID)
}

// GenerateSchedule implements the rule-based allocation algorithm
func (a *Application) GenerateSchedule(householdID int64, week string) ([]domain.ChoreAssignment, error) {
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

	if len(availableUsers) == 0 {
		return nil, errors.New("no available users to assign chores")
	}

	// 3. Rule-based assignment (naive fair distribution based on difficulty)
	var assignments []domain.ChoreAssignment
	userWorkload := make(map[int64]int32)
	for _, uid := range availableUsers {
		userWorkload[uid] = 0
	}

	// Shuffle chores to randomize a bit before assigning
	rand.Seed(time.Now().UnixNano())
	rand.Shuffle(len(chores), func(i, j int) {
		chores[i], chores[j] = chores[j], chores[i]
	})

	for _, chore := range chores {
		// Find user with least workload
		var selectedUser int64 = -1
		var minWorkload int32 = -1

		for _, uid := range availableUsers {
			wl := userWorkload[uid]
			if selectedUser == -1 || wl < minWorkload {
				selectedUser = uid
				minWorkload = wl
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
		}
	}

	// 4. Save assignments
	err = a.db.SaveAssignments(assignments)
	if err != nil {
		return nil, err
	}

	return assignments, nil
}

func (a *Application) CompleteChore(assignmentID int64, userID int64) error {
	return a.db.CompleteChore(assignmentID, userID)
}
