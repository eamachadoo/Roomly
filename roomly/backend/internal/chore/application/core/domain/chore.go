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

// WeekOf returns the ISO week key (e.g. "2026-W15") for a given day.
func WeekOf(day time.Time) string {
	y, w := day.ISOWeek()
	return fmt.Sprintf("%d-W%02d", y, w)
}
