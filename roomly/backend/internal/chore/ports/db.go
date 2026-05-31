package ports

import (
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/domain"
)

type DBPort interface {
	SaveUserSchedule(schedule *domain.UserSchedule) error
	GetUserSchedules(householdID int64, memberIDs []int64) ([]domain.UserSchedule, error)
	GetMySchedule(userID int64) (*domain.UserSchedule, error)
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
	UpdateChore(id int64, name, description string, difficulty int32, frequency string, timesPerPeriod int32, icon string) (*domain.Chore, error)
	DeleteChore(id int64) error
	GetOverdueAssignments(householdID int64, before time.Time) ([]domain.OverdueAssignment, error)
	SaveFeedback(feedback *domain.ChoreFeedback) error
	GetFeedbackByHousehold(householdID int64) ([]domain.ChoreFeedback, error)
	// GetCompletedDurationByUser returns the sum of duration_minutes (default 15 if 0)
	// of completed assignments per user since `since`. Also returns the
	// completed-assignment count per user. Days strictly < since are skipped.
	GetCompletedDurationByUser(householdID int64, since time.Time) (map[int64]int32, map[int64]int32, error)
}
