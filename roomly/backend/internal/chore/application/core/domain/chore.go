package domain

import "time"

type Chore struct {
	ID          int64
	HouseholdID int64
	Name        string
	Description string
	Difficulty  int32
	CreatedAt   time.Time
}

type ChoreAssignment struct {
	ID               int64
	ChoreID          int64
	AssignedToUserID int64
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
