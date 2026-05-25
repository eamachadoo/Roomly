package ports

import (
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/domain"
)

type DBPort interface {
	SaveUserSchedule(schedule *domain.UserSchedule) error
	GetUserSchedules(householdID int64) ([]domain.UserSchedule, error)
	CreateChore(chore *domain.Chore) (*domain.Chore, error)
	GetHouseholdChores(householdID int64) ([]domain.Chore, error)
	SaveAssignments(assignments []domain.ChoreAssignment) ([]domain.ChoreAssignment, error)
	GetAssignmentsByWeek(householdID int64, week string) ([]domain.ChoreAssignment, error)
	GetAssignmentsByMonth(householdID int64, year int, month int) ([]domain.ChoreAssignment, error)
	GetPastAssignments(householdID int64) ([]domain.ChoreAssignment, error)
	DeleteUncompletedAssignments(householdID int64, week string) error
	DeleteUncompletedMonthlyAssignments(householdID int64, year int, month int) error
	CompleteChore(assignmentID int64, userID int64) error
	UncompleteChore(assignmentID int64, userID int64) error
	UpdateChore(id int64, name, description string, difficulty int32) (*domain.Chore, error)
	DeleteChore(id int64) error
	SetUserChoreDifficulty(ucd *domain.UserChoreDifficulty) error
	GetUserChoresDifficulty(userID, householdID int64) ([]domain.UserChoreDifficulty, error)
	GetAllUserChoresDifficulty(householdID int64) ([]domain.UserChoreDifficulty, error)
	GetOverdueAssignments(householdID int64, before time.Time) ([]domain.OverdueAssignment, error)
}
