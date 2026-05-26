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

// WeekOf returns the ISO week key (e.g. "2026-W15") for a given day.
func WeekOf(day time.Time) string {
	y, w := day.ISOWeek()
	return fmt.Sprintf("%d-W%02d", y, w)
}
