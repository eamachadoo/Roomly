package db

import (
	"encoding/json"
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/domain"
	"gorm.io/gorm"
)

// compile-time check that Adapter satisfies the extended DBPort
var _ interface {
	GetAssignmentsByMonth(int64, int, int) ([]domain.ChoreAssignment, error)
	DeleteUncompletedMonthlyAssignments(int64, int, int) error
	GetOverdueAssignments(int64, time.Time) ([]domain.OverdueAssignment, error)
} = (*Adapter)(nil)

type Adapter struct {
	db *gorm.DB
}

type Chore struct {
	gorm.Model
	HouseholdID     int64
	Name            string
	Description     string
	Difficulty      int32
	Frequency       string
	TimesPerPeriod  int32
	DurationMinutes int32 // 0 = unknown
	Icon            string
}

type ChoreFeedback struct {
	gorm.Model
	ChoreID         int64 `gorm:"index"`
	UserID          int64
	Rating          int32 // -1 or 1
	DurationMinutes int32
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
	FreeSlotsJSON string // JSON: {"mon":[8,9,14],"tue":[10,11]}
}

func NewAdapter(db *gorm.DB) (*Adapter, error) {
	err := db.AutoMigrate(&Chore{}, &ChoreAssignment{}, &UserSchedule{}, &ChoreFeedback{})
	if err != nil {
		return nil, err
	}
	return &Adapter{db: db}, nil
}

func (a *Adapter) SaveUserSchedule(schedule *domain.UserSchedule) error {
	raw, err := json.Marshal(schedule.FreeSlots)
	if err != nil {
		return err
	}
	s := &UserSchedule{
		UserID:        schedule.UserID,
		HouseholdID:   schedule.HouseholdID,
		FreeSlotsJSON: string(raw),
	}

	var existing UserSchedule
	if err := a.db.Where("user_id = ? AND household_id = ?", s.UserID, s.HouseholdID).First(&existing).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return a.db.Create(s).Error
		}
		return err
	}

	existing.FreeSlotsJSON = s.FreeSlotsJSON
	return a.db.Save(&existing).Error
}

func (a *Adapter) GetMySchedule(userID int64) (*domain.UserSchedule, error) {
	var s UserSchedule
	err := a.db.Where("user_id = ? AND household_id = 0", userID).First(&s).Error
	if err == gorm.ErrRecordNotFound {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	slots := map[string][]int{}
	if s.FreeSlotsJSON != "" {
		_ = json.Unmarshal([]byte(s.FreeSlotsJSON), &slots)
	}
	return &domain.UserSchedule{UserID: s.UserID, HouseholdID: s.HouseholdID, FreeSlots: slots}, nil
}

func (a *Adapter) GetUserSchedules(householdID int64, memberIDs []int64) ([]domain.UserSchedule, error) {
	var schedules []UserSchedule
	if err := a.db.Where("household_id = ?", householdID).Find(&schedules).Error; err != nil {
		return nil, err
	}

	// For members who don't have a household-specific schedule, fall back to their
	// global schedule (household_id = 0) saved during onboarding.
	if len(memberIDs) > 0 {
		hasSchedule := make(map[int64]bool)
		for _, s := range schedules {
			hasSchedule[s.UserID] = true
		}
		var missing []int64
		for _, id := range memberIDs {
			if !hasSchedule[id] {
				missing = append(missing, id)
			}
		}
		if len(missing) > 0 {
			var global []UserSchedule
			if err := a.db.Where("household_id = 0 AND user_id IN ?", missing).Find(&global).Error; err != nil {
				return nil, err
			}
			schedules = append(schedules, global...)
		}
	}

	var res []domain.UserSchedule
	for _, s := range schedules {
		slots := map[string][]int{}
		if s.FreeSlotsJSON != "" {
			_ = json.Unmarshal([]byte(s.FreeSlotsJSON), &slots)
		}
		res = append(res, domain.UserSchedule{
			UserID:      s.UserID,
			HouseholdID: s.HouseholdID,
			FreeSlots:   slots,
		})
	}
	return res, nil
}

func (a *Adapter) CreateChore(chore *domain.Chore) (*domain.Chore, error) {
	c := &Chore{
		HouseholdID:     chore.HouseholdID,
		Name:            chore.Name,
		Description:     chore.Description,
		Difficulty:      chore.Difficulty,
		Frequency:       chore.Frequency,
		TimesPerPeriod:  chore.TimesPerPeriod,
		DurationMinutes: chore.DurationMinutes,
		Icon:            chore.Icon,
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
			ID:              int64(c.ID),
			HouseholdID:     c.HouseholdID,
			Name:            c.Name,
			Description:     c.Description,
			Difficulty:      c.Difficulty,
			Frequency:       c.Frequency,
			TimesPerPeriod:  c.TimesPerPeriod,
			DurationMinutes: c.DurationMinutes,
			Icon:            c.Icon,
			CreatedAt:       c.CreatedAt,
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

func (a *Adapter) UpdateChore(id int64, name, description string, difficulty int32, frequency string, timesPerPeriod int32, icon string) (*domain.Chore, error) {
	var c Chore
	if err := a.db.First(&c, id).Error; err != nil {
		return nil, err
	}
	c.Name = name
	c.Description = description
	c.Difficulty = difficulty
	c.Frequency = frequency
	c.TimesPerPeriod = timesPerPeriod
	c.Icon = icon
	if err := a.db.Save(&c).Error; err != nil {
		return nil, err
	}
	return &domain.Chore{
		ID:              int64(c.ID),
		HouseholdID:     c.HouseholdID,
		Name:            c.Name,
		Description:     c.Description,
		Difficulty:      c.Difficulty,
		Frequency:       c.Frequency,
		TimesPerPeriod:  c.TimesPerPeriod,
		DurationMinutes: c.DurationMinutes,
		Icon:            c.Icon,
		CreatedAt:       c.CreatedAt,
	}, nil
}

func (a *Adapter) SaveFeedback(feedback *domain.ChoreFeedback) error {
	f := &ChoreFeedback{
		ChoreID:         feedback.ChoreID,
		UserID:          feedback.UserID,
		Rating:          feedback.Rating,
		DurationMinutes: feedback.DurationMinutes,
	}
	if err := a.db.Create(f).Error; err != nil {
		return err
	}
	// If a duration was provided and the chore doesn't have one yet, set it.
	if feedback.DurationMinutes > 0 {
		a.db.Model(&Chore{}).Where("id = ? AND duration_minutes = 0", feedback.ChoreID).
			Update("duration_minutes", feedback.DurationMinutes)
	}
	return nil
}

func (a *Adapter) GetFeedbackByHousehold(householdID int64) ([]domain.ChoreFeedback, error) {
	var choreIDs []int64
	if err := a.db.Model(&Chore{}).Where("household_id = ?", householdID).Pluck("id", &choreIDs).Error; err != nil {
		return nil, err
	}
	if len(choreIDs) == 0 {
		return nil, nil
	}
	var rows []ChoreFeedback
	if err := a.db.Where("chore_id IN ?", choreIDs).Find(&rows).Error; err != nil {
		return nil, err
	}
	res := make([]domain.ChoreFeedback, len(rows))
	for i, r := range rows {
		res[i] = domain.ChoreFeedback{
			ID:              int64(r.ID),
			ChoreID:         r.ChoreID,
			UserID:          r.UserID,
			Rating:          r.Rating,
			DurationMinutes: r.DurationMinutes,
			CreatedAt:       r.CreatedAt,
		}
	}
	return res, nil
}

func (a *Adapter) DeleteChore(id int64) error {
	return a.db.Delete(&Chore{}, id).Error
}

// GetCompletedDurationByUser sums duration_minutes (defaulting to 15 when unknown)
// of completed chore assignments per user for `householdID` since `since`.
// Returns (durationByUser, countByUser).
func (a *Adapter) GetCompletedDurationByUser(householdID int64, since time.Time) (map[int64]int32, map[int64]int32, error) {
	var chores []Chore
	if err := a.db.Where("household_id = ?", householdID).Find(&chores).Error; err != nil {
		return nil, nil, err
	}
	if len(chores) == 0 {
		return map[int64]int32{}, map[int64]int32{}, nil
	}

	choreDuration := make(map[int64]int32, len(chores))
	choreIDs := make([]int64, 0, len(chores))
	for _, c := range chores {
		dur := c.DurationMinutes
		if dur == 0 {
			dur = 15
		}
		choreDuration[int64(c.ID)] = dur
		choreIDs = append(choreIDs, int64(c.ID))
	}

	var assignments []ChoreAssignment
	if err := a.db.Where(
		"chore_id IN ? AND completed = ? AND day >= ?",
		choreIDs, true, since,
	).Find(&assignments).Error; err != nil {
		return nil, nil, err
	}

	durationByUser := make(map[int64]int32)
	countByUser := make(map[int64]int32)
	for _, asgn := range assignments {
		d, ok := choreDuration[asgn.ChoreID]
		if !ok {
			continue
		}
		durationByUser[asgn.AssignedToUserID] += d
		countByUser[asgn.AssignedToUserID]++
	}
	return durationByUser, countByUser, nil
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

