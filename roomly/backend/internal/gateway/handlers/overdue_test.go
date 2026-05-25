package handlers

import (
	"reflect"
	"testing"
)

func TestPickTopOverduePerUser_EmptyInput(t *testing.T) {
	got := pickTopOverduePerUser(nil, 2)
	if got != nil {
		t.Errorf("expected nil, got %v", got)
	}
}

func TestPickTopOverduePerUser_MaxLEZeroReturnsNil(t *testing.T) {
	items := []overdueItem{{AssignmentID: 1, UserID: 100, Difficulty: 3}}
	if got := pickTopOverduePerUser(items, 0); got != nil {
		t.Errorf("expected nil for max=0, got %v", got)
	}
	if got := pickTopOverduePerUser(items, -1); got != nil {
		t.Errorf("expected nil for max=-1, got %v", got)
	}
}

func TestPickTopOverduePerUser_KeepsAllWhenWithinLimit(t *testing.T) {
	items := []overdueItem{
		{AssignmentID: 1, UserID: 100, Difficulty: 3},
		{AssignmentID: 2, UserID: 100, Difficulty: 1},
	}
	got := pickTopOverduePerUser(items, 5)
	if len(got) != 2 {
		t.Fatalf("expected 2 items, got %d", len(got))
	}
}

func TestPickTopOverduePerUser_LimitsToTopByDifficulty(t *testing.T) {
	// User 100 has 4 overdue items, limit is 2, expect top 2 by difficulty.
	items := []overdueItem{
		{AssignmentID: 1, UserID: 100, Difficulty: 2},
		{AssignmentID: 2, UserID: 100, Difficulty: 5}, // top
		{AssignmentID: 3, UserID: 100, Difficulty: 1},
		{AssignmentID: 4, UserID: 100, Difficulty: 4}, // 2nd
	}
	got := pickTopOverduePerUser(items, 2)
	if len(got) != 2 {
		t.Fatalf("expected 2 items, got %d", len(got))
	}
	if got[0].AssignmentID != 2 || got[1].AssignmentID != 4 {
		t.Errorf("expected top-2 to be assignments [2,4], got [%d,%d]", got[0].AssignmentID, got[1].AssignmentID)
	}
}

func TestPickTopOverduePerUser_GroupsAcrossUsersIndependently(t *testing.T) {
	items := []overdueItem{
		{AssignmentID: 1, UserID: 100, Difficulty: 5},
		{AssignmentID: 2, UserID: 200, Difficulty: 2},
		{AssignmentID: 3, UserID: 100, Difficulty: 3},
		{AssignmentID: 4, UserID: 100, Difficulty: 4},
		{AssignmentID: 5, UserID: 200, Difficulty: 1},
	}
	got := pickTopOverduePerUser(items, 2)
	if len(got) != 4 {
		t.Fatalf("expected 4 items (2 per user), got %d", len(got))
	}

	// First user 100, then user 200 (input encounter order)
	wantAsgnIDs := []int64{1, 4, 2, 5}
	gotIDs := make([]int64, len(got))
	for i, it := range got {
		gotIDs[i] = it.AssignmentID
	}
	if !reflect.DeepEqual(gotIDs, wantAsgnIDs) {
		t.Errorf("expected assignment order %v, got %v", wantAsgnIDs, gotIDs)
	}
}

func TestPickTopOverduePerUser_TieBreaksByAssignmentIDAsc(t *testing.T) {
	items := []overdueItem{
		{AssignmentID: 7, UserID: 100, Difficulty: 3},
		{AssignmentID: 3, UserID: 100, Difficulty: 3},
		{AssignmentID: 5, UserID: 100, Difficulty: 3},
	}
	got := pickTopOverduePerUser(items, 2)
	if got[0].AssignmentID != 3 || got[1].AssignmentID != 5 {
		t.Errorf("expected ties broken by AssignmentID asc -> [3,5], got [%d,%d]", got[0].AssignmentID, got[1].AssignmentID)
	}
}
