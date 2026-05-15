#!/bin/bash
# Integration test for the notification service.
# Run with: bash scripts/test_notifications.sh
# Requires the full stack to be running: cd roomly/backend && make run

API_URL="http://localhost:8080/api/v1"

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

PASS=0
FAIL=0

pass() { echo -e "${GREEN}  PASS${NC} $1"; ((PASS++)); }
fail() { echo -e "${RED}  FAIL${NC} $1"; ((FAIL++)); }

# curl wrapper: always succeeds (no -f), prints response
api() { curl -s "$@"; }

expect_contains() {
  local label="$1" json="$2" needle="$3"
  if echo "$json" | grep -qE "$needle"; then
    pass "$label"
  else
    fail "$label — '${needle}' not found"
    echo "    Response: $json"
  fi
}

expect_not_contains() {
  local label="$1" json="$2" needle="$3"
  if echo "$json" | grep -qE "$needle"; then
    fail "$label — '${needle}' unexpectedly found"
    echo "    Response: $json"
  else
    pass "$label"
  fi
}

expect_field() {
  local label="$1" json="$2" field="$3" expected="$4"
  actual=$(echo "$json" | grep -oE "\"${field}\":[^,}]+" | head -n1 | sed 's/.*://;s/[" ]//g')
  if [[ "$actual" == "$expected" ]]; then
    pass "$label (${field}=${actual})"
  else
    fail "$label — expected ${field}=${expected}, got '${actual}'"
    echo "    Response: $json"
  fi
}

echo ""
echo "=== Roomly Notification Service — Integration Tests ==="
echo ""

# ── Setup: two users + household ──────────────────────────────────────────────

echo -e "${YELLOW}[Setup] Registering users & household${NC}"

SUFFIX="notiftest_$$"

api -X POST "$API_URL/register" -H "Content-Type: application/json" \
  -d "{\"email\":\"alice_${SUFFIX}@roomly.app\",\"password\":\"pw1234\",\"phone\":\"+351910000001\"}" > /dev/null

LOGIN1=$(api -X POST "$API_URL/login" -H "Content-Type: application/json" \
  -d "{\"email\":\"alice_${SUFFIX}@roomly.app\",\"password\":\"pw1234\"}")
TOKEN1=$(echo "$LOGIN1" | grep -oE '"token":"[^"]+' | cut -d'"' -f4)
USER1_ID=$(echo "$LOGIN1" | grep -oE '"id":[0-9]+' | head -n1 | grep -oE '[0-9]+')

api -X POST "$API_URL/register" -H "Content-Type: application/json" \
  -d "{\"email\":\"bob_${SUFFIX}@roomly.app\",\"password\":\"pw1234\",\"phone\":\"+351910000002\"}" > /dev/null

LOGIN2=$(api -X POST "$API_URL/login" -H "Content-Type: application/json" \
  -d "{\"email\":\"bob_${SUFFIX}@roomly.app\",\"password\":\"pw1234\"}")
TOKEN2=$(echo "$LOGIN2" | grep -oE '"token":"[^"]+' | cut -d'"' -f4)
USER2_ID=$(echo "$LOGIN2" | grep -oE '"id":[0-9]+' | head -n1 | grep -oE '[0-9]+')

HOUSEHOLD=$(api -X POST "$API_URL/households" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d '{"name":"Notif Test House","type":"university","manage_groceries":true,"manage_chores":true,"manage_debts":true}')
HOUSE_ID=$(echo "$HOUSEHOLD" | grep -oE '"id":[0-9]+' | head -n1 | grep -oE '[0-9]+')

if [[ -z "$TOKEN1" || -z "$TOKEN2" || -z "$HOUSE_ID" ]]; then
  echo -e "${RED}  ERROR: Setup failed — check the stack is running (make run)${NC}"
  echo "  LOGIN1: $LOGIN1"
  echo "  LOGIN2: $LOGIN2"
  echo "  HOUSEHOLD: $HOUSEHOLD"
  exit 1
fi

echo "  Alice ID=$USER1_ID  Bob ID=$USER2_ID  Household ID=$HOUSE_ID"
echo ""

# ── Test 1: No notifications yet ──────────────────────────────────────────────

echo -e "${YELLOW}[1] No notifications at start${NC}"

RES=$(api -X GET "$API_URL/notifications" -H "Authorization: Bearer $TOKEN2")
# Empty list can be null or [] depending on Go JSON serialisation
expect_not_contains "Bob has no notifications initially" "$RES" '"type":'

echo ""

# ── Test 2: household_invite notification ─────────────────────────────────────

echo -e "${YELLOW}[2] Invite trigger → household_invite notification for Bob${NC}"

api -X POST "$API_URL/households/$HOUSE_ID/invite" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d "{\"email_to_invite\":\"bob_${SUFFIX}@roomly.app\"}" > /dev/null

RES=$(api -X GET "$API_URL/notifications" -H "Authorization: Bearer $TOKEN2")
expect_contains     "Bob receives household_invite notification" "$RES" '"type":"household_invite"'
expect_not_contains "Notification is unread"                "$RES" '"read":true'

NOTIF_ID=$(echo "$RES" | grep -oE '"id":[0-9]+' | head -n1 | grep -oE '[0-9]+')

echo ""

# ── Test 3: unread_only filter ────────────────────────────────────────────────

echo -e "${YELLOW}[3] unread_only filter${NC}"

RES_UNREAD=$(api -X GET "$API_URL/notifications?unread_only=true" -H "Authorization: Bearer $TOKEN2")
expect_contains "unread_only=true returns the invite" "$RES_UNREAD" '"type":"household_invite"'

echo ""

# ── Test 4: mark single notification as read ─────────────────────────────────

echo -e "${YELLOW}[4] Mark single notification as read${NC}"

MARK_RES=$(api -X PUT "$API_URL/notifications/$NOTIF_ID/read" -H "Authorization: Bearer $TOKEN2")
expect_field "Mark-as-read succeeds" "$MARK_RES" "success" "true"

RES_AFTER=$(api -X GET "$API_URL/notifications?unread_only=true" -H "Authorization: Bearer $TOKEN2")
expect_not_contains "invite gone from unread_only list after marking read" "$RES_AFTER" '"type":"household_invite"'

echo ""

# ── Test 5: expense_added notification ───────────────────────────────────────

echo -e "${YELLOW}[5] LogExpense trigger → expense_added notification for Bob${NC}"

TODAY=$(date +%Y-%m-%d)
api -X POST "$API_URL/households/$HOUSE_ID/expenses" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d "{\"paid_by_user_id\":${USER1_ID},\"amount\":60.00,\"description\":\"Electricity bill\",\"date\":\"${TODAY}\",\"split_among_user_ids\":[${USER1_ID},${USER2_ID}]}" > /dev/null

RES=$(api -X GET "$API_URL/notifications?unread_only=true" -H "Authorization: Bearer $TOKEN2")
expect_contains "Bob receives expense_added notification" "$RES" '"type":"expense_added"'
expect_contains "Expense body contains amount"            "$RES" '60.00'

echo ""

# ── Test 6: expense payer gets no expense notification ───────────────────────

echo -e "${YELLOW}[6] Payer (Alice) does NOT receive her own expense notification${NC}"

RES=$(api -X GET "$API_URL/notifications" -H "Authorization: Bearer $TOKEN1")
expect_not_contains "Alice has no expense_added notification" "$RES" '"type":"expense_added"'

echo ""

# ── Test 7: chore_completed notification ─────────────────────────────────────

echo -e "${YELLOW}[7] CompleteChore trigger → chore_completed notification${NC}"

api -X POST "$API_URL/households/$HOUSE_ID/chores" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d '{"name":"Vacuum","description":"Vacuum all rooms","difficulty":2}' > /dev/null

api -X POST "$API_URL/households/$HOUSE_ID/chores/availability" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d '{"schedule":{"available_days":["Monday","Tuesday","Wednesday","Thursday","Friday"],"is_unavailable":false}}' > /dev/null

api -X POST "$API_URL/households/$HOUSE_ID/chores/availability" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN2" \
  -d '{"schedule":{"available_days":["Monday","Tuesday","Wednesday","Thursday","Friday"],"is_unavailable":false}}' > /dev/null

WEEK=$(date +%Y-W%V)
SCHEDULE=$(api -X GET "$API_URL/households/$HOUSE_ID/chores/schedule?week=$WEEK" \
  -H "Authorization: Bearer $TOKEN1")

ASSIGNMENT_ID=$(echo "$SCHEDULE" | grep -oE '"id":[0-9]+' | head -n1 | grep -oE '[0-9]+')
ASSIGNED_USER=$(echo "$SCHEDULE" | grep -oE '"assigned_to_user_id":[0-9]+' | head -n1 | grep -oE '[0-9]+')

if [[ -z "$ASSIGNMENT_ID" ]]; then
  fail "No assignment generated — cannot test chore_completed"
  echo "    Schedule response: $SCHEDULE"
else
  echo "  Assignment ID=$ASSIGNMENT_ID  assigned_to=$ASSIGNED_USER"
  if [[ "$ASSIGNED_USER" == "$USER1_ID" ]]; then
    COMPLETING_TOKEN="$TOKEN1"; COMPLETING_USER="Alice"
  else
    COMPLETING_TOKEN="$TOKEN2"; COMPLETING_USER="Bob"
  fi

  api -X POST "$API_URL/households/$HOUSE_ID/chores/assignments/$ASSIGNMENT_ID/complete" \
    -H "Authorization: Bearer $COMPLETING_TOKEN" > /dev/null

  RES=$(api -X GET "$API_URL/notifications?unread_only=true" -H "Authorization: Bearer $COMPLETING_TOKEN")
  expect_contains "$COMPLETING_USER receives chore_completed notification" "$RES" '"type":"chore_completed"'
fi

echo ""

# ── Test 8: mark-all-as-read ──────────────────────────────────────────────────

echo -e "${YELLOW}[8] Mark all notifications as read${NC}"

MARK_ALL_RES=$(api -X PUT "$API_URL/notifications/read-all" -H "Authorization: Bearer $TOKEN2")
expect_field "mark-all-as-read succeeds" "$MARK_ALL_RES" "success" "true"

RES=$(api -X GET "$API_URL/notifications?unread_only=true" -H "Authorization: Bearer $TOKEN2")
expect_not_contains "Bob has no unread notifications after mark-all" "$RES" '"type":'

echo ""

# ── Test 9: cross-user isolation ─────────────────────────────────────────────

echo -e "${YELLOW}[9] Cross-user isolation — Alice cannot see Bob's notifications${NC}"

BOB_NOTIFS=$(api -X GET "$API_URL/notifications" -H "Authorization: Bearer $TOKEN2")
BOB_NOTIF_ID=$(echo "$BOB_NOTIFS" | grep -oE '"id":[0-9]+' | head -n1 | grep -oE '[0-9]+')

ALICE_NOTIFS=$(api -X GET "$API_URL/notifications" -H "Authorization: Bearer $TOKEN1")

if [[ -n "$BOB_NOTIF_ID" ]]; then
  expect_not_contains "Alice's notification list does not contain Bob's notification ID" \
    "$ALICE_NOTIFS" "\"id\":$BOB_NOTIF_ID"
fi

# Alice tries to mark Bob's notification as read — WHERE user_id=Alice means 0 rows affected
if [[ -n "$BOB_NOTIF_ID" ]]; then
  api -X PUT "$API_URL/notifications/$BOB_NOTIF_ID/read" -H "Authorization: Bearer $TOKEN1" > /dev/null
  BOB_CHECK=$(api -X GET "$API_URL/notifications" -H "Authorization: Bearer $TOKEN2")
  expect_contains "Bob's notification still exists after Alice's mark attempt" \
    "$BOB_CHECK" "\"id\":$BOB_NOTIF_ID"
fi

echo ""

# ── Results ───────────────────────────────────────────────────────────────────

echo "================================================="
echo -e "Results: ${GREEN}${PASS} passed${NC}  ${RED}${FAIL} failed${NC}"
echo "================================================="
echo ""

[[ $FAIL -eq 0 ]]
