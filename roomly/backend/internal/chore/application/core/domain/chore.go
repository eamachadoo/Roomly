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
	ID             int64
	HouseholdID    int64
	Name           string
	Description    string
	Difficulty     int32
	Frequency      string
	TimesPerPeriod int32
	CreatedAt      time.Time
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
	UserID        int64
	HouseholdID   int64
	AvailableDays []string
	IsUnavailable bool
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
