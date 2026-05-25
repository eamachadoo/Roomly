package db

import (
	"strings"
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/domain"
	"gorm.io/gorm"
)

// compile-time check that Adapter satisfies the extended DBPort
var _ interface {
	GetAssignmentsByMonth(int64, int, int) ([]domain.ChoreAssignment, error)
	DeleteUncompletedMonthlyAssignments(int64, int, int) error
	SetUserChoreDifficulty(*domain.UserChoreDifficulty) error
	GetUserChoresDifficulty(int64, int64) ([]domain.UserChoreDifficulty, error)
	GetAllUserChoresDifficulty(int64) ([]domain.UserChoreDifficulty, error)
	GetOverdueAssignments(int64, time.Time) ([]domain.OverdueAssignment, error)
} = (*Adapter)(nil)

type Adapter struct {
	db *gorm.DB
}

type Chore struct {
	gorm.Model
	HouseholdID    int64
	Name           string
	Description    string
	Difficulty     int32
	Frequency      string
	TimesPerPeriod int32
}

type ChoreAssignment struct {
	gorm.Model
	ChoreID          int64
	AssignedToUserID int64
	Day              time.Time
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

type UserChoreDifficulty struct {
	gorm.Model
	UserID           int64 `gorm:"uniqueIndex:idx_ucd_user_chore"`
	ChoreID          int64 `gorm:"uniqueIndex:idx_ucd_user_chore"`
	Difficulty       int32
	EstimatedMinutes int32
}

func NewAdapter(db *gorm.DB) (*Adapter, error) {
	err := db.AutoMigrate(&Chore{}, &ChoreAssignment{}, &UserSchedule{}, &UserChoreDifficulty{})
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
		HouseholdID:    chore.HouseholdID,
		Name:           chore.Name,
		Description:    chore.Description,
		Difficulty:     chore.Difficulty,
		Frequency:      chore.Frequency,
		TimesPerPeriod: chore.TimesPerPeriod,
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
			ID:             int64(c.ID),
			HouseholdID:    c.HouseholdID,
			Name:           c.Name,
			Description:    c.Description,
			Difficulty:     c.Difficulty,
			Frequency:      c.Frequency,
			TimesPerPeriod: c.TimesPerPeriod,
			CreatedAt:      c.CreatedAt,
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
			Day:              asgn.Day,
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
			Day:              d.Day,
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
			Day:              a.Day,
			Week:             a.Week,
			Completed:        a.Completed,
			CreatedAt:        a.CreatedAt,
		})
	}
	return res, nil
}

func (a *Adapter) GetAssignmentsByMonth(householdID int64, year int, month int) ([]domain.ChoreAssignment, error) {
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

	start := time.Date(year, time.Month(month), 1, 0, 0, 0, 0, time.UTC)
	end := start.AddDate(0, 1, 0)

	var assignments []ChoreAssignment
	if err := a.db.Where("chore_id IN ? AND day >= ? AND day < ?", choreIDs, start, end).Find(&assignments).Error; err != nil {
		return nil, err
	}

	var res []domain.ChoreAssignment
	for _, a := range assignments {
		res = append(res, domain.ChoreAssignment{
			ID:               int64(a.ID),
			ChoreID:          a.ChoreID,
			AssignedToUserID: a.AssignedToUserID,
			Day:              a.Day,
			Week:             a.Week,
			Completed:        a.Completed,
			CreatedAt:        a.CreatedAt,
		})
	}
	return res, nil
}

func (a *Adapter) DeleteUncompletedMonthlyAssignments(householdID int64, year int, month int) error {
	var chores []Chore
	if err := a.db.Where("household_id = ? AND frequency = ?", householdID, domain.FrequencyMonthly).Find(&chores).Error; err != nil {
		return err
	}
	var choreIDs []int64
	for _, c := range chores {
		choreIDs = append(choreIDs, int64(c.ID))
	}
	if len(choreIDs) == 0 {
		return nil
	}

	start := time.Date(year, time.Month(month), 1, 0, 0, 0, 0, time.UTC)
	end := start.AddDate(0, 1, 0)

	return a.db.Where("chore_id IN ? AND completed = ? AND day >= ? AND day < ?", choreIDs, false, start, end).
		Delete(&ChoreAssignment{}).Error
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
			Day:              a.Day,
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
		ID:             int64(c.ID),
		HouseholdID:    c.HouseholdID,
		Name:           c.Name,
		Description:    c.Description,
		Difficulty:     c.Difficulty,
		Frequency:      c.Frequency,
		TimesPerPeriod: c.TimesPerPeriod,
		CreatedAt:      c.CreatedAt,
	}, nil
}

func (a *Adapter) DeleteChore(id int64) error {
	return a.db.Delete(&Chore{}, id).Error
}

func (a *Adapter) SetUserChoreDifficulty(ucd *domain.UserChoreDifficulty) error {
	record := &UserChoreDifficulty{
		UserID:           ucd.UserID,
		ChoreID:          ucd.ChoreID,
		Difficulty:       ucd.Difficulty,
		EstimatedMinutes: ucd.EstimatedMinutes,
	}
	var existing UserChoreDifficulty
	err := a.db.Where("user_id = ? AND chore_id = ?", ucd.UserID, ucd.ChoreID).First(&existing).Error
	if err == gorm.ErrRecordNotFound {
		return a.db.Create(record).Error
	}
	if err != nil {
		return err
	}
	existing.Difficulty = ucd.Difficulty
	existing.EstimatedMinutes = ucd.EstimatedMinutes
	return a.db.Save(&existing).Error
}

func (a *Adapter) GetUserChoresDifficulty(userID, householdID int64) ([]domain.UserChoreDifficulty, error) {
	// Get chore IDs belonging to this household
	var chores []Chore
	if err := a.db.Where("household_id = ?", householdID).Find(&chores).Error; err != nil {
		return nil, err
	}
	choreIDs := make([]int64, 0, len(chores))
	for _, c := range chores {
		choreIDs = append(choreIDs, int64(c.ID))
	}
	if len(choreIDs) == 0 {
		return []domain.UserChoreDifficulty{}, nil
	}

	var records []UserChoreDifficulty
	if err := a.db.Where("user_id = ? AND chore_id IN ?", userID, choreIDs).Find(&records).Error; err != nil {
		return nil, err
	}

	res := make([]domain.UserChoreDifficulty, 0, len(records))
	for _, r := range records {
		res = append(res, domain.UserChoreDifficulty{
			UserID:           r.UserID,
			ChoreID:          r.ChoreID,
			Difficulty:       r.Difficulty,
			EstimatedMinutes: r.EstimatedMinutes,
		})
	}
	return res, nil
}

func (a *Adapter) GetOverdueAssignments(householdID int64, before time.Time) ([]domain.OverdueAssignment, error) {
	var chores []Chore
	if err := a.db.Where("household_id = ?", householdID).Find(&chores).Error; err != nil {
		return nil, err
	}
	if len(chores) == 0 {
		return []domain.OverdueAssignment{}, nil
	}

	choreByID := make(map[int64]Chore, len(chores))
	choreIDs := make([]int64, 0, len(chores))
	for _, c := range chores {
		choreByID[int64(c.ID)] = c
		choreIDs = append(choreIDs, int64(c.ID))
	}

	var assignments []ChoreAssignment
	if err := a.db.Where(
		"chore_id IN ? AND completed = ? AND day < ? AND day > ?",
		choreIDs, false, before, time.Time{},
	).Order("day desc").Find(&assignments).Error; err != nil {
		return nil, err
	}

	res := make([]domain.OverdueAssignment, 0, len(assignments))
	for _, a := range assignments {
		ch, ok := choreByID[a.ChoreID]
		if !ok {
			continue
		}
		res = append(res, domain.OverdueAssignment{
			Assignment: domain.ChoreAssignment{
				ID:               int64(a.ID),
				ChoreID:          a.ChoreID,
				AssignedToUserID: a.AssignedToUserID,
				Day:              a.Day,
				Week:             a.Week,
				Completed:        a.Completed,
				CreatedAt:        a.CreatedAt,
			},
			ChoreName:  ch.Name,
			Difficulty: ch.Difficulty,
		})
	}
	return res, nil
}

func (a *Adapter) GetAllUserChoresDifficulty(householdID int64) ([]domain.UserChoreDifficulty, error) {
	var chores []Chore
	if err := a.db.Where("household_id = ?", householdID).Find(&chores).Error; err != nil {
		return nil, err
	}
	choreIDs := make([]int64, 0, len(chores))
	for _, c := range chores {
		choreIDs = append(choreIDs, int64(c.ID))
	}
	if len(choreIDs) == 0 {
		return []domain.UserChoreDifficulty{}, nil
	}

	var records []UserChoreDifficulty
	if err := a.db.Where("chore_id IN ?", choreIDs).Find(&records).Error; err != nil {
		return nil, err
	}

	res := make([]domain.UserChoreDifficulty, 0, len(records))
	for _, r := range records {
		res = append(res, domain.UserChoreDifficulty{
			UserID:           r.UserID,
			ChoreID:          r.ChoreID,
			Difficulty:       r.Difficulty,
			EstimatedMinutes: r.EstimatedMinutes,
		})
	}
	return res, nil
}
