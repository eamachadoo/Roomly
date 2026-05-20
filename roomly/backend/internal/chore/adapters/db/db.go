package db

import (
	"strings"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/domain"
	"gorm.io/gorm"
)

type Adapter struct {
	db *gorm.DB
}

type Chore struct {
	gorm.Model
	HouseholdID int64
	Name        string
	Description string
	Difficulty  int32
}

type ChoreAssignment struct {
	gorm.Model
	ChoreID          int64
	AssignedToUserID int64
	Week             string
	Completed        bool
}

type UserSchedule struct {
	gorm.Model
	UserID        int64  `gorm:"uniqueIndex:idx_user_household"`
	HouseholdID   int64  `gorm:"uniqueIndex:idx_user_household"`
	AvailableDays string // comma separated
	IsUnavailable bool
}

func NewAdapter(db *gorm.DB) (*Adapter, error) {
	err := db.AutoMigrate(&Chore{}, &ChoreAssignment{}, &UserSchedule{})
	if err != nil {
		return nil, err
	}
	return &Adapter{db: db}, nil
}

func (a *Adapter) SaveUserSchedule(schedule *domain.UserSchedule) error {
	s := &UserSchedule{
		UserID:        schedule.UserID,
		HouseholdID:   schedule.HouseholdID,
		AvailableDays: strings.Join(schedule.AvailableDays, ","),
		IsUnavailable: schedule.IsUnavailable,
	}

	// Create or update based on user_id and household_id
	var existing UserSchedule
	if err := a.db.Where("user_id = ? AND household_id = ?", s.UserID, s.HouseholdID).First(&existing).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return a.db.Create(s).Error
		}
		return err
	}

	existing.AvailableDays = s.AvailableDays
	existing.IsUnavailable = s.IsUnavailable
	return a.db.Save(&existing).Error
}

func (a *Adapter) GetUserSchedules(householdID int64) ([]domain.UserSchedule, error) {
	var schedules []UserSchedule
	if err := a.db.Where("household_id = ?", householdID).Find(&schedules).Error; err != nil {
		return nil, err
	}

	var res []domain.UserSchedule
	for _, s := range schedules {
		days := []string{}
		if s.AvailableDays != "" {
			days = strings.Split(s.AvailableDays, ",")
		}
		res = append(res, domain.UserSchedule{
			UserID:        s.UserID,
			HouseholdID:   s.HouseholdID,
			AvailableDays: days,
			IsUnavailable: s.IsUnavailable,
		})
	}
	return res, nil
}

func (a *Adapter) CreateChore(chore *domain.Chore) (*domain.Chore, error) {
	c := &Chore{
		HouseholdID: chore.HouseholdID,
		Name:        chore.Name,
		Description: chore.Description,
		Difficulty:  chore.Difficulty,
	}

	if err := a.db.Create(c).Error; err != nil {
		return nil, err
	}

	chore.ID = int64(c.ID)
	chore.CreatedAt = c.CreatedAt
	return chore, nil
}

func (a *Adapter) GetHouseholdChores(householdID int64) ([]domain.Chore, error) {
	var chores []Chore
	if err := a.db.Where("household_id = ?", householdID).Find(&chores).Error; err != nil {
		return nil, err
	}

	var res []domain.Chore
	for _, c := range chores {
		res = append(res, domain.Chore{
			ID:          int64(c.ID),
			HouseholdID: c.HouseholdID,
			Name:        c.Name,
			Description: c.Description,
			Difficulty:  c.Difficulty,
			CreatedAt:   c.CreatedAt,
		})
	}
	return res, nil
}

func (a *Adapter) SaveAssignments(assignments []domain.ChoreAssignment) ([]domain.ChoreAssignment, error) {
	if len(assignments) == 0 {
		return nil, nil
	}

	var dbAssignments []ChoreAssignment
	for _, asgn := range assignments {
		dbAssignments = append(dbAssignments, ChoreAssignment{
			ChoreID:          asgn.ChoreID,
			AssignedToUserID: asgn.AssignedToUserID,
			Week:             asgn.Week,
			Completed:        asgn.Completed,
		})
	}

	if err := a.db.Create(&dbAssignments).Error; err != nil {
		return nil, err
	}

	var res []domain.ChoreAssignment
	for _, d := range dbAssignments {
		res = append(res, domain.ChoreAssignment{
			ID:               int64(d.ID),
			ChoreID:          d.ChoreID,
			AssignedToUserID: d.AssignedToUserID,
			Week:             d.Week,
			Completed:        d.Completed,
			CreatedAt:        d.CreatedAt,
		})
	}
	return res, nil
}

func (a *Adapter) GetAssignmentsByWeek(householdID int64, week string) ([]domain.ChoreAssignment, error) {
	// First get chores for the household
	var chores []Chore
	if err := a.db.Where("household_id = ?", householdID).Find(&chores).Error; err != nil {
		return nil, err
	}

	var choreIDs []int64
	for _, c := range chores {
		choreIDs = append(choreIDs, int64(c.ID))
	}

	if len(choreIDs) == 0 {
		return []domain.ChoreAssignment{}, nil
	}

	var assignments []ChoreAssignment
	if err := a.db.Where("week = ? AND chore_id IN ?", week, choreIDs).Find(&assignments).Error; err != nil {
		return nil, err
	}

	var res []domain.ChoreAssignment
	for _, a := range assignments {
		res = append(res, domain.ChoreAssignment{
			ID:               int64(a.ID),
			ChoreID:          a.ChoreID,
			AssignedToUserID: a.AssignedToUserID,
			Week:             a.Week,
			Completed:        a.Completed,
			CreatedAt:        a.CreatedAt,
		})
	}
	return res, nil
}

func (a *Adapter) CompleteChore(assignmentID int64, userID int64) error {
	return a.db.Model(&ChoreAssignment{}).
		Where("id = ? AND assigned_to_user_id = ?", assignmentID, userID).
		Update("completed", true).Error
}

func (a *Adapter) UncompleteChore(assignmentID int64, userID int64) error {
	return a.db.Model(&ChoreAssignment{}).
		Where("id = ? AND assigned_to_user_id = ?", assignmentID, userID).
		Update("completed", false).Error
}

func (a *Adapter) GetPastAssignments(householdID int64) ([]domain.ChoreAssignment, error) {
	// First get chores for the household
	var chores []Chore
	if err := a.db.Where("household_id = ?", householdID).Find(&chores).Error; err != nil {
		return nil, err
	}

	var choreIDs []int64
	for _, c := range chores {
		choreIDs = append(choreIDs, int64(c.ID))
	}

	if len(choreIDs) == 0 {
		return []domain.ChoreAssignment{}, nil
	}

	var assignments []ChoreAssignment
	if err := a.db.Where("chore_id IN ?", choreIDs).Order("created_at desc").Find(&assignments).Error; err != nil {
		return nil, err
	}

	var res []domain.ChoreAssignment
	for _, a := range assignments {
		res = append(res, domain.ChoreAssignment{
			ID:               int64(a.ID),
			ChoreID:          a.ChoreID,
			AssignedToUserID: a.AssignedToUserID,
			Week:             a.Week,
			Completed:        a.Completed,
			CreatedAt:        a.CreatedAt,
		})
	}
	return res, nil
}

func (a *Adapter) DeleteUncompletedAssignments(householdID int64, week string) error {
	// First get chores for the household
	var chores []Chore
	if err := a.db.Where("household_id = ?", householdID).Find(&chores).Error; err != nil {
		return err
	}

	var choreIDs []int64
	for _, c := range chores {
		choreIDs = append(choreIDs, int64(c.ID))
	}

	if len(choreIDs) == 0 {
		return nil
	}

	return a.db.Where("week = ? AND completed = ? AND chore_id IN ?", week, false, choreIDs).Delete(&ChoreAssignment{}).Error
}

func (a *Adapter) UpdateChore(id int64, name, description string, difficulty int32) (*domain.Chore, error) {
	var c Chore
	if err := a.db.First(&c, id).Error; err != nil {
		return nil, err
	}
	c.Name = name
	c.Description = description
	c.Difficulty = difficulty
	if err := a.db.Save(&c).Error; err != nil {
		return nil, err
	}
	return &domain.Chore{
		ID:          int64(c.ID),
		HouseholdID: c.HouseholdID,
		Name:        c.Name,
		Description: c.Description,
		Difficulty:  c.Difficulty,
		CreatedAt:   c.CreatedAt,
	}, nil
}

func (a *Adapter) DeleteChore(id int64) error {
	return a.db.Delete(&Chore{}, id).Error
}
