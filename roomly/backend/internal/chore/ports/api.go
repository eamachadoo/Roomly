package ports

import (
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/domain"
)

type APIPort interface {
	SetUserAvailability(schedule *domain.UserSchedule) error
	CreateChore(chore *domain.Chore) (*domain.Chore, error)
	GetHouseholdChores(householdID int64) ([]domain.Chore, error)
	GenerateSchedule(householdID int64, week string, fallbackUserIDs []int64) ([]domain.ChoreAssignment, error)
	GenerateMonthlySchedule(householdID int64, year int, month int, fallbackUserIDs []int64) ([]domain.ChoreAssignment, error)
	GetSchedule(householdID int64, week string) ([]domain.ChoreAssignment, error)
	CompleteChore(assignmentID int64, userID int64) error
	UncompleteChore(assignmentID int64, userID int64) error
	UpdateChore(id int64, householdID int64, name, description string, difficulty int32) (*domain.Chore, error)
	DeleteChore(id int64, householdID int64) error
	SetUserChoreDifficulty(ucd *domain.UserChoreDifficulty) error
	GetUserChoresDifficulty(userID, householdID int64) ([]domain.UserChoreDifficulty, error)
	GetOverdueAssignments(householdID int64, before time.Time) ([]domain.OverdueAssignment, error)
}
