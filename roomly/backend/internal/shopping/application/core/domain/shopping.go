package domain

import "time"

type ShoppingItem struct {
	ID              int64
	HouseholdID     int64
	Name            string
	Quantity        string
	AddedByUserID   int64
	IsPersonal      bool
	ClaimedByUserID int64
	Completed       bool
	CreatedAt       time.Time
}
