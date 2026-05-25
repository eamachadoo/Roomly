package handlers

import "sort"

// overdueItem is the gateway's flat view of an overdue chore assignment,
// decoupled from the chore service proto so it can be unit-tested in isolation.
type overdueItem struct {
	AssignmentID int64
	UserID       int64
	ChoreID      int64
	ChoreName    string
	Difficulty   int32
}

// pickTopOverduePerUser groups items by user, sorts each group by descending
// difficulty (assignment ID ascending breaks ties for deterministic output),
// and keeps at most maxPerUser items per group. Order across users is preserved
// from the input's first-occurrence-per-user order.
func pickTopOverduePerUser(items []overdueItem, maxPerUser int) []overdueItem {
	if maxPerUser <= 0 || len(items) == 0 {
		return nil
	}

	byUser := map[int64][]overdueItem{}
	userOrder := []int64{}
	for _, it := range items {
		if _, seen := byUser[it.UserID]; !seen {
			userOrder = append(userOrder, it.UserID)
		}
		byUser[it.UserID] = append(byUser[it.UserID], it)
	}

	var result []overdueItem
	for _, uid := range userOrder {
		group := byUser[uid]
		sort.SliceStable(group, func(i, j int) bool {
			if group[i].Difficulty != group[j].Difficulty {
				return group[i].Difficulty > group[j].Difficulty
			}
			return group[i].AssignmentID < group[j].AssignmentID
		})
		if len(group) > maxPerUser {
			group = group[:maxPerUser]
		}
		result = append(result, group...)
	}
	return result
}
