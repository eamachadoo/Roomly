package ports

import "github.com/roomly/backend/internal/chore/application/core/domain"

type APIPort interface {
	SetUserAvailability(schedule *domain.UserSchedule) error
	CreateChore(chore *domain.Chore) (*domain.Chore, error)
	GetHouseholdChores(householdID int64) ([]domain.Chore, error)
	GenerateSchedule(householdID int64, week string) ([]domain.ChoreAssignment, error)
	GetSchedule(householdID int64, week string) ([]domain.ChoreAssignment, error)
	CompleteChore(assignmentID int64, userID int64) error
}
