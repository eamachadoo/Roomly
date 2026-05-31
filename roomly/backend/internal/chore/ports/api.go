package ports

import (
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/domain"
)

type APIPort interface {
	SetUserAvailability(schedule *domain.UserSchedule) error
	GetMySchedule(userID int64) (*domain.UserSchedule, error)
	CreateChore(chore *domain.Chore) (*domain.Chore, error)
	GetHouseholdChores(householdID int64) ([]domain.Chore, error)
	GenerateSchedule(householdID int64, week string, fallbackUserIDs []int64) ([]domain.ChoreAssignment, error)
	GenerateMonthlySchedule(householdID int64, year int, month int, fallbackUserIDs []int64) ([]domain.ChoreAssignment, error)
	GetSchedule(householdID int64, week string) ([]domain.ChoreAssignment, error)
	CompleteChore(assignmentID int64, userID int64) error
	UncompleteChore(assignmentID int64, userID int64) error
	UpdateChore(id int64, householdID int64, name, description string, difficulty int32, frequency string, timesPerPeriod int32, icon string) (*domain.Chore, error)
	DeleteChore(id int64, householdID int64) error
	GetOverdueAssignments(householdID int64, before time.Time) ([]domain.OverdueAssignment, error)
	SubmitFeedback(choreID int64, userID int64, rating int32, durationMinutes int32) error
	// GetFairnessScores returns one MemberFairness per memberID for the
	// chores completed since `since` in `householdID`. Members with zero
	// completions are included with zero values. Also returns the total
	// summed difficulty across all members.
	GetFairnessScores(householdID int64, memberIDs []int64, since time.Time) ([]domain.MemberFairness, int32, error)
}
