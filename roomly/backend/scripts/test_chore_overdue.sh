#!/bin/bash
# E2E test for overdue chore notifications.
# Creates 3 DAILY chores, sets one user as the only available one, generates a
# weekly schedule, then calls check-overdue twice to prove rate-limit (max 2/day
# per user) and idempotency.

set -e

API_URL="http://localhost:8080/api/v1"
TS=$(date +%s)

bold() { printf "\n\033[1;36m== %s ==\033[0m\n" "$1"; }
ok()   { printf "\033[1;32m[OK]\033[0m %s\n" "$1"; }
fail() { printf "\033[1;31m[FAIL]\033[0m %s\n" "$1"; exit 1; }

bold "1. Register & login Alice"
curl -s -X POST "$API_URL/register" -H "Content-Type: application/json" \
  -d "{\"email\":\"overdue_alice_${TS}@test.app\",\"password\":\"password123\",\"name\":\"Alice\"}" > /dev/null
L=$(curl -s -X POST "$API_URL/login" -H "Content-Type: application/json" \
  -d "{\"email\":\"overdue_alice_${TS}@test.app\",\"password\":\"password123\"}")
TOKEN=$(echo "$L" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
USER_ID=$(echo "$L" | grep -o '"id":[0-9]*' | head -1 | grep -o '[0-9]*')
echo "Alice id=$USER_ID"

bold "2. Create household"
H=$(curl -s -X POST "$API_URL/households" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"name\":\"Overdue Test $TS\",\"type\":\"university\",\"manage_chores\":true}")
HID=$(echo "$H" | grep -o '"id":[0-9]*' | head -1 | grep -o '[0-9]*')
echo "Household id=$HID"

bold "3. Make Alice available all days"
curl -s -X POST "$API_URL/households/$HID/chores/availability" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"schedule":{"available_days":["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],"is_unavailable":false}}' > /dev/null
echo "OK"

bold "4. Create 3 DAILY chores with different difficulties (1, 5, 3)"
for entry in "Sweep:1" "DeepClean:5" "Tidy:3"; do
  name="${entry%:*}"
  diff="${entry#*:}"
  R=$(curl -s -X POST "$API_URL/households/$HID/chores" -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN" \
    -d "{\"name\":\"$name\",\"description\":\"daily test\",\"difficulty\":$diff,\"frequency\":\"DAILY\",\"times_per_period\":1}")
  echo "  $name (diff=$diff) -> $R"
done

bold "5. Generate schedule for LAST week (so assignments are in the past)"
# yesterday belongs to a week; we compute its ISO week key
YESTERDAY_WEEK=$(python3 -c "import datetime; y=datetime.date.today()-datetime.timedelta(days=1); print(f'{y.isocalendar()[0]}-W{y.isocalendar()[1]:02d}')")
echo "Generating week: $YESTERDAY_WEEK"
SCHED=$(curl -s -X POST "$API_URL/households/$HID/chores/schedule/generate" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"week\":\"$YESTERDAY_WEEK\"}")
NUM=$(echo "$SCHED" | grep -o '"chore_id"' | wc -l | tr -d ' ')
echo "Assignments generated: $NUM (expected 21 = 3 chores × 7 days)"
[ "$NUM" = "21" ] && ok "21 assignments created" || echo "  (note: count differs but continuing)"

bold "6. First call: POST /chores/check-overdue (expect 2 created)"
R1=$(curl -s -X POST "$API_URL/households/$HID/chores/check-overdue" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN")
echo "$R1"
CAND=$(echo "$R1" | grep -o '"candidates":[0-9]*' | grep -o '[0-9]*')
CREATED=$(echo "$R1" | grep -o '"created":[0-9]*' | grep -o '[0-9]*')
SKIPPED=$(echo "$R1" | grep -o '"skipped":[0-9]*' | grep -o '[0-9]*')
echo "candidates=$CAND created=$CREATED skipped=$SKIPPED"
[ "$CAND" = "2" ] && ok "rate-limit picked top 2 of 3 yesterday's assignments" || fail "expected 2 candidates (rate-limit), got $CAND"
[ "$CREATED" = "2" ] && ok "2 notifications created" || fail "expected created=2, got $CREATED"

bold "7. Second call: POST /chores/check-overdue (expect 2 skipped = idempotent)"
R2=$(curl -s -X POST "$API_URL/households/$HID/chores/check-overdue" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN")
echo "$R2"
CREATED2=$(echo "$R2" | grep -o '"created":[0-9]*' | grep -o '[0-9]*')
SKIPPED2=$(echo "$R2" | grep -o '"skipped":[0-9]*' | grep -o '[0-9]*')
[ "$CREATED2" = "0" ] && ok "no new notifications (idempotent)" || fail "expected created=0, got $CREATED2"
[ "$SKIPPED2" = "2" ] && ok "2 skipped due to existing notifs" || fail "expected skipped=2, got $SKIPPED2"

bold "8. List Alice's notifications: expect 2 of type 'chore_overdue'"
N=$(curl -s -X GET "$API_URL/notifications?unread_only=false" -H "Authorization: Bearer $TOKEN")
echo "$N" | python3 -m json.tool 2>/dev/null || echo "$N"
OVD=$(echo "$N" | grep -o '"type":"chore_overdue"' | wc -l | tr -d ' ')
[ "$OVD" = "2" ] && ok "2 chore_overdue notifications visible to Alice" || fail "expected 2 chore_overdue notifs, got $OVD"

bold "9. Verify rate-limit chose top 2 by difficulty (DeepClean=5 and Tidy=3, NOT Sweep=1)"
echo "$N" | grep -q "DeepClean" && ok "DeepClean (diff=5) notified" || fail "DeepClean missing from notifs"
echo "$N" | grep -q "Tidy" && ok "Tidy (diff=3) notified" || fail "Tidy missing from notifs"
echo "$N" | grep -q "Sweep" && fail "Sweep (diff=1) should have been filtered out by rate-limit" || ok "Sweep (diff=1) correctly excluded"

bold "All assertions passed"
