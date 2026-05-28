package domain

import (
	"fmt"
	"time"
)

const (
	FrequencyDaily   = "DAILY"
	FrequencyWeekly  = "WEEKLY"
	FrequencyMonthly = "MONTHLY"
)

type Chore struct {
	ID              int64
	HouseholdID     int64
	Name            string
	Description     string
	Difficulty      int32
	Frequency       string
	TimesPerPeriod  int32
	DurationMinutes int32 // 0 = unknown; populated on first completion feedback
	CreatedAt       time.Time
}

type ChoreFeedback struct {
	ID              int64
	ChoreID         int64
	UserID          int64
	Rating          int32 // -1 = thumbs down, 1 = thumbs up
	DurationMinutes int32 // 0 = user skipped
	CreatedAt       time.Time
}

type ChoreAssignment struct {
	ID               int64
	ChoreID          int64
	AssignedToUserID int64
	Day              time.Time
	Week             string
	Completed        bool
	CreatedAt        time.Time
}

type UserSchedule struct {
	UserID      int64
	HouseholdID int64
	// FreeSlots maps 3-letter day keys ("mon","tue",...,"sun") to a list of
	// free hours (0-23). An empty map means no preferences set.
	FreeSlots map[string][]int
}

var dayKeyToName = map[string]string{
	"mon": "Monday", "tue": "Tuesday", "wed": "Wednesday",
	"thu": "Thursday", "fri": "Friday", "sat": "Saturday", "sun": "Sunday",
}

// AvailableDayNames returns the full day names (e.g. "Monday") for every day
// key that has at least one free hour.
func (s *UserSchedule) AvailableDayNames() []string {
	var days []string
	for key, hours := range s.FreeSlots {
		if len(hours) > 0 {
			if name, ok := dayKeyToName[key]; ok {
				days = append(days, name)
			}
		}
	}
	return days
}

// OverdueAssignment bundles a past-due ChoreAssignment with the parent Chore
// data the caller needs for ranking and rendering (name and difficulty).
type OverdueAssignment struct {
	Assignment ChoreAssignment
	ChoreName  string
	Difficulty int32
}

// UserChoreDifficulty holds a user's personal perception of a chore's cost.
// Difficulty overrides Chore.Difficulty in the scheduling algorithm.
// EstimatedMinutes is how long the user expects the task to take.
type UserChoreDifficulty struct {
	UserID           int64
	ChoreID          int64
	Difficulty       int32 // 1–5; overrides Chore.Difficulty for this user
	EstimatedMinutes int32 // 1–480
}

// WeekOf returns the ISO week key (e.g. "2026-W15") for a given day.
func WeekOf(day time.Time) string {
	y, w := day.ISOWeek()
	return fmt.Sprintf("%d-W%02d", y, w)
}

// MemberFairness summarises one member's chore contribution over a window.
// Ratio = Share / FairShare, where FairShare = 1/N (equal distribution).
//   Ratio == 1.0 → doing exactly their fair share
//   Ratio  > 1.0 → doing more than their fair share
//   Ratio  < 1.0 → doing less than their fair share
type MemberFairness struct {
	UserID              int64
	CompletedDifficulty int32
	CompletedCount      int32
	Share               float64
	FairShare           float64
	Ratio               float64
}
