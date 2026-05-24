#!/bin/bash
# E2E test for chore frequency + per-user difficulty features.
# Exercises: WEEKLY (1x and 3x), DAILY, MONTHLY, Day field, validation errors.

set -e

API_URL="http://localhost:8080/api/v1"
TS=$(date +%s)

bold() { printf "\n\033[1;36m== %s ==\033[0m\n" "$1"; }
ok()   { printf "\033[1;32m[OK]\033[0m %s\n" "$1"; }
fail() { printf "\033[1;31m[FAIL]\033[0m %s\n" "$1"; exit 1; }

bold "1. Register two users"
R1=$(curl -s -X POST "$API_URL/register" -H "Content-Type: application/json" \
  -d "{\"email\":\"alice_${TS}@test.app\",\"password\":\"password123\",\"name\":\"Alice\"}")
echo "$R1"
R2=$(curl -s -X POST "$API_URL/register" -H "Content-Type: application/json" \
  -d "{\"email\":\"bob_${TS}@test.app\",\"password\":\"password123\",\"name\":\"Bob\"}")
echo "$R2"

bold "2. Login"
L1=$(curl -s -X POST "$API_URL/login" -H "Content-Type: application/json" \
  -d "{\"email\":\"alice_${TS}@test.app\",\"password\":\"password123\"}")
TOKEN1=$(echo "$L1" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
USER1_ID=$(echo "$L1" | grep -o '"id":[0-9]*' | head -1 | grep -o '[0-9]*')
L2=$(curl -s -X POST "$API_URL/login" -H "Content-Type: application/json" \
  -d "{\"email\":\"bob_${TS}@test.app\",\"password\":\"password123\"}")
TOKEN2=$(echo "$L2" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
USER2_ID=$(echo "$L2" | grep -o '"id":[0-9]*' | head -1 | grep -o '[0-9]*')
echo "Alice id=$USER1_ID | Bob id=$USER2_ID"

bold "3. Create household + invite Bob"
HOUSE=$(curl -s -X POST "$API_URL/households" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d "{\"name\":\"Freq Test House $TS\",\"type\":\"university\",\"manage_groceries\":false,\"manage_chores\":true,\"manage_debts\":false}")
echo "$HOUSE"
HID=$(echo "$HOUSE" | grep -o '"id":[0-9]*' | head -1 | grep -o '[0-9]*')
curl -s -X POST "$API_URL/households/$HID/invite" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d "{\"email_to_invite\":\"bob_${TS}@test.app\"}" > /dev/null
echo "Household id=$HID"

bold "4. RED CASE: create chore WITHOUT frequency (must FAIL with validation error)"
BAD=$(curl -s -X POST "$API_URL/households/$HID/chores" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d '{"name":"No frequency","description":"should fail","difficulty":3}')
echo "$BAD"
echo "$BAD" | grep -q "frequency" && ok "validation rejected missing frequency" || fail "expected frequency validation error"

bold "5. RED CASE: DAILY with times_per_period != 1 (must FAIL)"
BAD2=$(curl -s -X POST "$API_URL/households/$HID/chores" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d '{"name":"Daily 2x","description":"bad","difficulty":2,"frequency":"DAILY","times_per_period":2}')
echo "$BAD2"
echo "$BAD2" | grep -q "DAILY" && ok "rejected DAILY with times_per_period=2" || fail "expected DAILY validation error"

bold "6. RED CASE: WEEKLY with times_per_period=10 (must FAIL, > 7)"
BAD3=$(curl -s -X POST "$API_URL/households/$HID/chores" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d '{"name":"Too many","description":"bad","difficulty":2,"frequency":"WEEKLY","times_per_period":10}')
echo "$BAD3"
echo "$BAD3" | grep -q "WEEKLY" && ok "rejected WEEKLY times_per_period=10" || fail "expected WEEKLY validation error"

bold "7. GREEN: create WEEKLY 1x"
C1=$(curl -s -X POST "$API_URL/households/$HID/chores" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d '{"name":"Take out trash","description":"weekly","difficulty":2,"frequency":"WEEKLY","times_per_period":1}')
echo "$C1"
echo "$C1" | grep -q '"frequency":"WEEKLY"' && ok "WEEKLY 1x created" || fail "missing frequency in response"

bold "8. GREEN: create WEEKLY 3x"
C2=$(curl -s -X POST "$API_URL/households/$HID/chores" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d '{"name":"Vacuum","description":"three times a week","difficulty":3,"frequency":"WEEKLY","times_per_period":3}')
echo "$C2"
echo "$C2" | grep -q '"times_per_period":3' && ok "WEEKLY 3x created" || fail "missing times_per_period=3"

bold "9. GREEN: create DAILY"
C3=$(curl -s -X POST "$API_URL/households/$HID/chores" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d '{"name":"Do dishes","description":"every day","difficulty":1,"frequency":"DAILY","times_per_period":1}')
echo "$C3"
echo "$C3" | grep -q '"frequency":"DAILY"' && ok "DAILY created" || fail "DAILY create failed"

bold "10. GREEN: create MONTHLY"
C4=$(curl -s -X POST "$API_URL/households/$HID/chores" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d '{"name":"Deep clean bathroom","description":"once a month","difficulty":5,"frequency":"MONTHLY","times_per_period":1}')
echo "$C4"
echo "$C4" | grep -q '"frequency":"MONTHLY"' && ok "MONTHLY created" || fail "MONTHLY create failed"

bold "11. Set availability — Alice (Mon/Wed/Fri), Bob (Tue/Thu/Sat)"
curl -s -X POST "$API_URL/households/$HID/chores/availability" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d '{"schedule":{"available_days":["Monday","Wednesday","Friday"],"is_unavailable":false}}'
echo ""
curl -s -X POST "$API_URL/households/$HID/chores/availability" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN2" \
  -d '{"schedule":{"available_days":["Tuesday","Thursday","Saturday"],"is_unavailable":false}}'
echo ""

bold "12. Generate schedule for week 2026-W20 — expect day field on each assignment"
SCHED=$(curl -s -X POST "$API_URL/households/$HID/chores/schedule/generate" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d '{"week":"2026-W20"}')
echo "$SCHED" | python3 -m json.tool 2>/dev/null || echo "$SCHED"

# Sanity counts
NUM_ASGN=$(echo "$SCHED" | grep -o '"chore_id"' | wc -l | tr -d ' ')
echo ""
echo "Total assignments: $NUM_ASGN"
echo "Expected: 1 (WEEKLY 1x) + 3 (WEEKLY 3x) + 7 (DAILY) = 11 (MONTHLY ignored by weekly schedule)"

echo "$SCHED" | grep -q '"day"' && ok "assignments include 'day' field" || fail "missing 'day' field in assignments"

bold "13. Inspect distinct days used (proves spread + DAILY 7-day coverage)"
echo "$SCHED" | grep -oE '"day":"[0-9-]+"' | sort -u

bold "14. Done"
echo "Household ID: $HID  | Week tested: 2026-W20"
echo "Tear down with: docker compose down -v"
