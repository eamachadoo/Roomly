package ports

import "github.com/roomly/backend/internal/chore/application/core/domain"

type DBPort interface {
	SaveUserSchedule(schedule *domain.UserSchedule) error
	GetUserSchedules(householdID int64) ([]domain.UserSchedule, error)
	CreateChore(chore *domain.Chore) (*domain.Chore, error)
	GetHouseholdChores(householdID int64) ([]domain.Chore, error)
	SaveAssignments(assignments []domain.ChoreAssignment) error
	GetAssignmentsByWeek(householdID int64, week string) ([]domain.ChoreAssignment, error)
	CompleteChore(assignmentID int64, userID int64) error
}
