package api

import (
	"errors"
	"fmt"
	"math/rand"
	"time"

	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/application/core/domain"
	"github.com/FEUP-LGP-2026/SC25/roomly/backend/internal/chore/ports"
)

type Application struct {
	db ports.DBPort
}

func NewApplication(db ports.DBPort) *Application {
	return &Application{
		db: db,
	}
}

func (a *Application) GetMySchedule(userID int64) (*domain.UserSchedule, error) {
	return a.db.GetMySchedule(userID)
}

func (a *Application) SetUserAvailability(schedule *domain.UserSchedule) error {
	err := a.db.SaveUserSchedule(schedule)
	if err != nil {
		return err
	}
	y, w := time.Now().ISOWeek()
	currentWeek := fmt.Sprintf("%d-W%02d", y, w)
	_, _ = a.GenerateSchedule(schedule.HouseholdID, currentWeek, nil)
	return nil
}

func (a *Application) CreateChore(chore *domain.Chore) (*domain.Chore, error) {
	if chore.Name == "" {
		return nil, errors.New("chore name cannot be empty")
	}
	if chore.Difficulty <= 0 {
		return nil, errors.New("chore difficulty must be strictly positive")
	}
	if err := validateFrequency(chore.Frequency, chore.TimesPerPeriod); err != nil {
		return nil, err
	}

	chore.CreatedAt = time.Now()
	res, err := a.db.CreateChore(chore)
	if err != nil {
		return nil, err
	}
	y, w := time.Now().ISOWeek()
	currentWeek := fmt.Sprintf("%d-W%02d", y, w)
	_, _ = a.GenerateSchedule(chore.HouseholdID, currentWeek, nil)
	return res, nil
}

func (a *Application) GetHouseholdChores(householdID int64) ([]domain.Chore, error) {
	return a.db.GetHouseholdChores(householdID)
}

func (a *Application) GetSchedule(householdID int64, week string) ([]domain.ChoreAssignment, error) {
	return a.db.GetAssignmentsByWeek(householdID, week)
}

// GenerateSchedule implements the rule-based allocation algorithm
func (a *Application) GenerateSchedule(householdID int64, week string, fallbackUserIDs []int64) ([]domain.ChoreAssignment, error) {
	// 0. Clear any existing uncompleted assignments for this week to avoid duplicates / redistribute
	_ = a.db.DeleteUncompletedAssignments(householdID, week)

	// 1. Get all chores for the household
	chores, err := a.db.GetHouseholdChores(householdID)
	if err != nil {
		return nil, err
	}
	if len(chores) == 0 {
		return []domain.ChoreAssignment{}, nil
	}

	// 2. Get all user schedules (falls back to global onboarding schedules for members without household-specific ones)
	schedules, err := a.db.GetUserSchedules(householdID, fallbackUserIDs)
	if err != nil {
		return nil, err
	}

	var availableUsers []int64
	availableDaysByUser := make(map[int64]map[string]bool)
	hasSchedule := make(map[int64]bool)
	for _, s := range schedules {
		availableUsers = append(availableUsers, s.UserID)
		hasSchedule[s.UserID] = true
		daySet := make(map[string]bool)
		for _, name := range s.AvailableDayNames() {
			daySet[name] = true
		}
		availableDaysByUser[s.UserID] = daySet
	}

	// Members who skipped availability setup have no schedule record.
	// Treat them as always available (empty daySet → availableCandidates includes them every day).
	for _, uid := range fallbackUserIDs {
		if !hasSchedule[uid] {
			availableUsers = append(availableUsers, uid)
			// availableDaysByUser[uid] intentionally left empty
		}
	}

	if len(availableUsers) == 0 {
		return nil, errors.New("no available users to assign chores")
	}

	// 2.5 Get past assignments for recency
	pastAssignments, _ := a.db.GetPastAssignments(householdID)
	// Map of chore_id -> user_id of who did it last
	lastAssignedTo := make(map[int64]int64)
	for _, asgn := range pastAssignments {
		if _, ok := lastAssignedTo[asgn.ChoreID]; !ok {
			lastAssignedTo[asgn.ChoreID] = asgn.AssignedToUserID
		}
	}

	// 2.6 Load feedback to build preference weights per (user, chore).
	allFeedback, _ := a.db.GetFeedbackByHousehold(householdID)
	type ratingAccum struct{ sum, count int32 }
	rawAccum := make(map[int64]map[int64]*ratingAccum) // userID → choreID → accum
	for _, f := range allFeedback {
		if rawAccum[f.UserID] == nil {
			rawAccum[f.UserID] = make(map[int64]*ratingAccum)
		}
		if rawAccum[f.UserID][f.ChoreID] == nil {
			rawAccum[f.UserID][f.ChoreID] = &ratingAccum{}
		}
		rawAccum[f.UserID][f.ChoreID].sum += f.Rating
		rawAccum[f.UserID][f.ChoreID].count++
	}
	// preferenceWeight[userID][choreID] = avg rating (-1.0 … 1.0)
	preferenceWeight := make(map[int64]map[int64]float64)
	for uid, choreMap := range rawAccum {
		preferenceWeight[uid] = make(map[int64]float64)
		for cid, acc := range choreMap {
			preferenceWeight[uid][cid] = float64(acc.sum) / float64(acc.count)
		}
	}
	// Normalise per-user preferences: compute each user's mean rating across
	// ALL chores (unrated count as 0), then subtract it when scoring.
	// This means rating everything identically cancels out completely —
	// only genuine relative preferences (liking some chores more than others)
	// influence assignment. Prevents gaming by rating everything as disliked.
	numChores := len(chores)
	userMeanPref := make(map[int64]float64)
	if numChores > 0 {
		for uid, choreMap := range preferenceWeight {
			var sum float64
			for _, w := range choreMap {
				sum += w
			}
			userMeanPref[uid] = sum / float64(numChores)
		}
	}

	// 3. Rule-based assignment (fair distribution based on duration + recency + preference)
	var assignments []domain.ChoreAssignment
	userWorkload := make(map[int64]int32)
	for _, uid := range availableUsers {
		userWorkload[uid] = 0
	}

	// Recalculate workload based on already existing assignments for THIS week.
	// Workload is in minutes; unknown duration defaults to 15.
	existingAssignments, _ := a.db.GetAssignmentsByWeek(householdID, week)
	for _, asgn := range existingAssignments {
		for _, ch := range chores {
			if ch.ID == asgn.ChoreID {
				dur := ch.DurationMinutes
				if dur == 0 {
					dur = 15
				}
				userWorkload[asgn.AssignedToUserID] += dur
			}
		}
	}

	// Find chores that are NOT already assigned this week
	assignedChoreIDs := make(map[int64]bool)
	for _, asgn := range existingAssignments {
		assignedChoreIDs[asgn.ChoreID] = true
	}

	var choresToAssign []domain.Chore
	for _, ch := range chores {
		if !assignedChoreIDs[ch.ID] {
			choresToAssign = append(choresToAssign, ch)
		}
	}

	// Shuffle chores to randomize a bit before assigning
	rand.Seed(time.Now().UnixNano())
	rand.Shuffle(len(choresToAssign), func(i, j int) {
		choresToAssign[i], choresToAssign[j] = choresToAssign[j], choresToAssign[i]
	})

	weekMonday, err := mondayOfISOWeek(week)
	if err != nil {
		return nil, err
	}

	// Track per-day total duration to avoid piling tasks on the same day.
	dayLoad := make(map[int]int32) // 0=Mon … 6=Sun
	for _, asgn := range existingAssignments {
		dayOffset := int(asgn.Day.Sub(weekMonday).Hours() / 24)
		if dayOffset >= 0 && dayOffset < 7 {
			for _, ch := range chores {
				if ch.ID == asgn.ChoreID {
					dur := ch.DurationMinutes
					if dur == 0 {
						dur = 15
					}
					dayLoad[dayOffset] += dur
					break
				}
			}
		}
	}

	for _, chore := range choresToAssign {
		// Monthly chores are not part of weekly generation — handled separately.
		if chore.Frequency == domain.FrequencyMonthly {
			continue
		}

		choreDur := chore.DurationMinutes
		if choreDur == 0 {
			choreDur = 15
		}

		occurrences := occurrencesPerWeek(chore)
		usedDays := make(map[int]bool) // one occurrence per day per chore

		for i := 0; i < occurrences; i++ {
			var selectedUser int64 = -1
			var selectedDay int = -1
			var bestScore int32 = -1

			pickBest := func(days []int) {
				for _, dayIdx := range days {
					if usedDays[dayIdx] {
						continue
					}
					targetDay := weekMonday.AddDate(0, 0, dayIdx)
					candidates := availableCandidates(availableUsers, availableDaysByUser, targetDay.Weekday().String())
					for _, uid := range candidates {
						score := userWorkload[uid] + dayLoad[dayIdx]
						// Recency penalty: avoid same person twice in a row.
						if last, ok := lastAssignedTo[chore.ID]; ok && last == uid {
							score += choreDur * 2
						}
						// Normalised preference: only the deviation from the user's
						// own mean matters, so rating everything identically has no effect.
						if rated, ok := preferenceWeight[uid][chore.ID]; ok {
							adjusted := rated - userMeanPref[uid]
							if adjusted != 0 {
								score -= int32(adjusted * float64(choreDur))
							}
						}
						if selectedUser == -1 || score < bestScore {
							selectedUser = uid
							selectedDay = dayIdx
							bestScore = score
						}
					}
				}
			}

			if chore.Frequency == domain.FrequencyDaily {
				// Daily: one fixed day per occurrence (Mon=0 … Sun=6), pick best user.
				pickBest([]int{i})
				// Fallback: if no candidate was found because all users are marked
				// unavailable on day i, assign anyway — daily chores must happen every
				// day regardless of schedule preferences.
				if selectedUser == -1 && !usedDays[i] {
					for _, uid := range availableUsers {
						score := userWorkload[uid] + dayLoad[i]
						if last, ok := lastAssignedTo[chore.ID]; ok && last == uid {
							score += choreDur * 2
						}
						if selectedUser == -1 || score < bestScore {
							selectedUser = uid
							selectedDay = i
							bestScore = score
						}
					}
				}
			} else {
				// Weekly: divide the week into N equal slots; pick the least-loaded
				// (day, user) pair within slot i.  This spreads chores across the
				// week and respects user availability instead of always using Mon.
				slotStart := (i * 7) / occurrences
				slotEnd := ((i + 1) * 7) / occurrences
				slotDays := make([]int, 0, slotEnd-slotStart)
				for d := slotStart; d < slotEnd; d++ {
					slotDays = append(slotDays, d)
				}
				pickBest(slotDays)

				// Fallback: if no candidate was found in the slot (e.g. all users
				// unavailable that slot), search the whole remaining week.
				if selectedUser == -1 {
					allDays := make([]int, 7)
					for d := range allDays {
						allDays[d] = d
					}
					pickBest(allDays)
				}
			}

			if selectedUser != -1 && selectedDay != -1 {
				usedDays[selectedDay] = true
				assignments = append(assignments, domain.ChoreAssignment{
					ChoreID:          chore.ID,
					AssignedToUserID: selectedUser,
					Day:              weekMonday.AddDate(0, 0, selectedDay),
					Week:             week,
					Completed:        false,
					CreatedAt:        time.Now(),
				})
				userWorkload[selectedUser] += choreDur
				dayLoad[selectedDay] += choreDur
				lastAssignedTo[chore.ID] = selectedUser
			}
		}
	}

	// 4. Save assignments — use the returned slice so IDs are populated.
	saved, err := a.db.SaveAssignments(assignments)
	if err != nil {
		return nil, err
	}

	return append(existingAssignments, saved...), nil
}

// GenerateMonthlySchedule creates one assignment per MONTHLY chore for the
// given year/month, choosing Day and assignee by workload + availability.
// Safe to call multiple times: clears uncompleted monthly assignments first.
func (a *Application) GenerateMonthlySchedule(householdID int64, year int, month int, fallbackUserIDs []int64) ([]domain.ChoreAssignment, error) {
	_ = a.db.DeleteUncompletedMonthlyAssignments(householdID, year, month)

	chores, err := a.db.GetHouseholdChores(householdID)
	if err != nil {
		return nil, err
	}

	schedules, err := a.db.GetUserSchedules(householdID, fallbackUserIDs)
	if err != nil {
		return nil, err
	}

	var availableUsers []int64
	for _, s := range schedules {
		availableUsers = append(availableUsers, s.UserID)
	}
	if len(availableUsers) == 0 {
		availableUsers = fallbackUserIDs
	}
	if len(availableUsers) == 0 {
		return nil, errors.New("no available users to assign monthly chores")
	}

	pastAssignments, _ := a.db.GetPastAssignments(householdID)
	lastAssignedTo := make(map[int64]int64)
	for _, asgn := range pastAssignments {
		if _, ok := lastAssignedTo[asgn.ChoreID]; !ok {
			lastAssignedTo[asgn.ChoreID] = asgn.AssignedToUserID
		}
	}

	userWorkload := make(map[int64]int32)
	for _, uid := range availableUsers {
		userWorkload[uid] = 0
	}

	// Pick a mid-month Saturday as the preferred day for monthly chores.
	// If that falls outside the month (edge case), land on the 15th.
	preferredDay := time.Date(year, time.Month(month), 15, 0, 0, 0, 0, time.UTC)

	var assignments []domain.ChoreAssignment
	for _, chore := range chores {
		if chore.Frequency != domain.FrequencyMonthly {
			continue
		}

		monthlyDur := chore.DurationMinutes
		if monthlyDur == 0 {
			monthlyDur = 15
		}
		var selectedUser int64 = -1
		var minScore int32 = -1
		for _, uid := range availableUsers {
			score := userWorkload[uid]
			if last, ok := lastAssignedTo[chore.ID]; ok && last == uid {
				score += monthlyDur * 2
			}
			if selectedUser == -1 || score < minScore {
				selectedUser = uid
				minScore = score
			}
		}

		if selectedUser != -1 {
			assignments = append(assignments, domain.ChoreAssignment{
				ChoreID:          chore.ID,
				AssignedToUserID: selectedUser,
				Day:              preferredDay,
				Week:             domain.WeekOf(preferredDay),
				Completed:        false,
				CreatedAt:        time.Now(),
			})
			dur := chore.DurationMinutes
			if dur == 0 {
				dur = 15
			}
			userWorkload[selectedUser] += dur
			lastAssignedTo[chore.ID] = selectedUser
		}
	}

	saved, err := a.db.SaveAssignments(assignments)
	if err != nil {
		return nil, err
	}
	return saved, nil
}

func (a *Application) CompleteChore(assignmentID int64, userID int64) error {
	return a.db.CompleteChore(assignmentID, userID)
}

func (a *Application) UncompleteChore(assignmentID int64, userID int64) error {
	return a.db.UncompleteChore(assignmentID, userID)
}

func (a *Application) SubmitFeedback(choreID int64, userID int64, rating int32, durationMinutes int32) error {
	return a.db.SaveFeedback(&domain.ChoreFeedback{
		ChoreID:         choreID,
		UserID:          userID,
		Rating:          rating,
		DurationMinutes: durationMinutes,
	})
}

func (a *Application) UpdateChore(id int64, householdID int64, name, description string, difficulty int32, frequency string, timesPerPeriod int32, icon string) (*domain.Chore, error) {
	if name == "" {
		return nil, errors.New("chore name cannot be empty")
	}
	if difficulty <= 0 {
		return nil, errors.New("chore difficulty must be strictly positive")
	}
	if err := validateFrequency(frequency, timesPerPeriod); err != nil {
		return nil, err
	}
	return a.db.UpdateChore(id, name, description, difficulty, frequency, timesPerPeriod, icon)
}

func (a *Application) DeleteChore(id int64, householdID int64) error {
	return a.db.DeleteChore(id)
}

// occurrencesPerWeek returns how many assignments a chore generates in a single
// weekly cycle. DAILY chores always occur 7 times; WEEKLY honors TimesPerPeriod.
func occurrencesPerWeek(chore domain.Chore) int {
	if chore.Frequency == domain.FrequencyDaily {
		return 7
	}
	return int(chore.TimesPerPeriod)
}

// availableCandidates returns users who listed dayName as a free day.
// Users with an empty FreeSlots map (explicitly set but blank) are treated as available any day.
// Users with no schedule record at all are not included in users, so they are never candidates.
// Returns an empty slice when all configured users are unavailable on dayName.
func availableCandidates(users []int64, daysByUser map[int64]map[string]bool, dayName string) []int64 {
	var out []int64
	for _, uid := range users {
		days := daysByUser[uid]
		if len(days) == 0 || days[dayName] {
			out = append(out, uid)
		}
	}
	return out
}

// mondayOfISOWeek parses an ISO week key (e.g. "2026-W15") and returns the
// Monday of that week as a UTC time at 00:00.
func mondayOfISOWeek(week string) (time.Time, error) {
	var year, weekNum int
	if _, err := fmt.Sscanf(week, "%d-W%d", &year, &weekNum); err != nil {
		return time.Time{}, fmt.Errorf("invalid week key %q: %w", week, err)
	}
	// Jan 4th is always in ISO week 1; walk back to that week's Monday.
	jan4 := time.Date(year, time.January, 4, 0, 0, 0, 0, time.UTC)
	weekday := int(jan4.Weekday())
	if weekday == 0 {
		weekday = 7 // Sunday -> 7 so Monday is 1
	}
	mondayWeek1 := jan4.AddDate(0, 0, -(weekday - 1))
	return mondayWeek1.AddDate(0, 0, (weekNum-1)*7), nil
}

// GetOverdueAssignments returns assignments in the given household whose Day
// is strictly before `before` and that have not yet been marked complete.
// Caller is responsible for any further filtering (e.g. "only yesterday").
func (a *Application) GetOverdueAssignments(householdID int64, before time.Time) ([]domain.OverdueAssignment, error) {
	return a.db.GetOverdueAssignments(householdID, before)
}

// GetFairnessScores returns one MemberFairness per memberID, plus the total
// summed difficulty across all members, for completed chores since `since`.
//
// Share        = member completed difficulty / total household completed difficulty
// FairShare    = 1 / N   (equal-distribution baseline)
// Ratio        = Share / FairShare. 1.0 = exactly fair share.
//
// If the household has no completions in the window, every member is returned
// with zeros and Ratio = 0; the frontend should display "no data" in that case.
func (a *Application) GetFairnessScores(householdID int64, memberIDs []int64, since time.Time) ([]domain.MemberFairness, int32, error) {
	if len(memberIDs) == 0 {
		return nil, 0, nil
	}

	diffByUser, countByUser, err := a.db.GetCompletedDurationByUser(householdID, since)
	if err != nil {
		return nil, 0, err
	}

	var total int32
	for _, d := range diffByUser {
		total += d
	}

	n := float64(len(memberIDs))
	fairShare := 1.0 / n

	result := make([]domain.MemberFairness, 0, len(memberIDs))
	for _, uid := range memberIDs {
		d := diffByUser[uid]
		c := countByUser[uid]
		var share, ratio float64
		if total > 0 {
			share = float64(d) / float64(total)
			ratio = share / fairShare
		}
		result = append(result, domain.MemberFairness{
			UserID:            uid,
			CompletedDuration: d,
			CompletedCount:    c,
			Share:             share,
			FairShare:         fairShare,
			Ratio:             ratio,
		})
	}
	return result, total, nil
}

func validateFrequency(frequency string, timesPerPeriod int32) error {
	switch frequency {
	case domain.FrequencyDaily:
		if timesPerPeriod != 1 {
			return errors.New("DAILY frequency must have times_per_period = 1")
		}
	case domain.FrequencyWeekly:
		if timesPerPeriod < 1 || timesPerPeriod > 7 {
			return errors.New("WEEKLY frequency must have times_per_period between 1 and 7")
		}
	case domain.FrequencyMonthly:
		if timesPerPeriod != 1 {
			return errors.New("MONTHLY frequency must have times_per_period = 1")
		}
	default:
		return fmt.Errorf("invalid frequency %q (allowed: DAILY, WEEKLY, MONTHLY)", frequency)
	}
	return nil
}
