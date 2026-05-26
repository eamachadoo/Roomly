#!/bin/bash
# E2E test for pair-wise balance + drill-down breakdown.
# Setup: 3 users in a household. Logs expenses with mixed splits.
# Verifies: pair-wise balances are direction-aware, drill-down filters to
# only the pair, settlement zeros out a pair, and unrelated expenses are
# ignored from the drill-down.

set -e

API_URL="http://localhost:8080/api/v1"
TS=$(date +%s)

bold() { printf "\n\033[1;36m== %s ==\033[0m\n" "$1"; }
ok()   { printf "\033[1;32m[OK]\033[0m %s\n" "$1"; }
fail() { printf "\033[1;31m[FAIL]\033[0m %s\n" "$1"; exit 1; }

bold "1. Register Alice / Bob / Carol"
RA=$(curl -s -X POST "$API_URL/register" -H "Content-Type: application/json" \
  -d "{\"email\":\"alice_${TS}@test.app\",\"password\":\"password123\",\"name\":\"Alice\"}")
RB=$(curl -s -X POST "$API_URL/register" -H "Content-Type: application/json" \
  -d "{\"email\":\"bob_${TS}@test.app\",\"password\":\"password123\",\"name\":\"Bob\"}")
RC=$(curl -s -X POST "$API_URL/register" -H "Content-Type: application/json" \
  -d "{\"email\":\"carol_${TS}@test.app\",\"password\":\"password123\",\"name\":\"Carol\"}")
echo "$RA"; echo "$RB"; echo "$RC"

bold "2. Login each"
LA=$(curl -s -X POST "$API_URL/login" -H "Content-Type: application/json" \
  -d "{\"email\":\"alice_${TS}@test.app\",\"password\":\"password123\"}")
TOKA=$(echo "$LA" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
AID=$(echo "$LA" | grep -o '"id":[0-9]*' | head -1 | grep -o '[0-9]*')
LB=$(curl -s -X POST "$API_URL/login" -H "Content-Type: application/json" \
  -d "{\"email\":\"bob_${TS}@test.app\",\"password\":\"password123\"}")
TOKB=$(echo "$LB" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
BID=$(echo "$LB" | grep -o '"id":[0-9]*' | head -1 | grep -o '[0-9]*')
LC=$(curl -s -X POST "$API_URL/login" -H "Content-Type: application/json" \
  -d "{\"email\":\"carol_${TS}@test.app\",\"password\":\"password123\"}")
CID=$(echo "$LC" | grep -o '"id":[0-9]*' | head -1 | grep -o '[0-9]*')
echo "Alice=$AID  Bob=$BID  Carol=$CID"

bold "3. Create household + invite Bob and Carol"
HOUSE=$(curl -s -X POST "$API_URL/households" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKA" \
  -d "{\"name\":\"PairTest House $TS\",\"type\":\"university\",\"manage_groceries\":false,\"manage_chores\":false,\"manage_debts\":true}")
HID=$(echo "$HOUSE" | grep -o '"id":[0-9]*' | head -1 | grep -o '[0-9]*')
curl -s -X POST "$API_URL/households/$HID/invite" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKA" -d "{\"email_to_invite\":\"bob_${TS}@test.app\"}" > /dev/null
curl -s -X POST "$API_URL/households/$HID/invite" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKA" -d "{\"email_to_invite\":\"carol_${TS}@test.app\"}" > /dev/null
echo "Household id=$HID"

bold "4. Log expenses"
echo "[E1] Alice paid 100€ for Groceries, split with Bob (50/50)"
curl -s -X POST "$API_URL/households/$HID/expenses" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKA" \
  -d "{\"paid_by_user_id\":$AID,\"amount\":100,\"description\":\"Groceries\",\"date\":\"2026-05-10\",\"split_among_user_ids\":[$AID,$BID]}" > /dev/null
echo "[E2] Bob paid 60€ for Beer, split with Alice (30/30)"
curl -s -X POST "$API_URL/households/$HID/expenses" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKB" \
  -d "{\"paid_by_user_id\":$BID,\"amount\":60,\"description\":\"Beer\",\"date\":\"2026-05-11\",\"split_among_user_ids\":[$AID,$BID]}" > /dev/null
echo "[E3] Alice paid 90€ for Cleaning supplies, split with Bob AND Carol (30/30/30)"
curl -s -X POST "$API_URL/households/$HID/expenses" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKA" \
  -d "{\"paid_by_user_id\":$AID,\"amount\":90,\"description\":\"Cleaning supplies\",\"date\":\"2026-05-12\",\"split_among_user_ids\":[$AID,$BID,$CID]}" > /dev/null
echo "[E4] Carol paid 20€ for Bread, split with Bob only (10/10) — Alice not involved"
curl -s -X POST "$API_URL/households/$HID/expenses" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKA" \
  -d "{\"paid_by_user_id\":$CID,\"amount\":20,\"description\":\"Bread (no Alice)\",\"date\":\"2026-05-13\",\"split_among_user_ids\":[$BID,$CID]}" > /dev/null

bold "5. GET Alice's pair-wise balances"
PAIR=$(curl -s -X GET "$API_URL/households/$HID/expenses/balances/pair-wise" \
  -H "Authorization: Bearer $TOKA")
echo "$PAIR" | python3 -m json.tool 2>/dev/null || echo "$PAIR"

# Alice expectations:
#   Bob:  +50 (E1) -30 (E2) +30 (E3) = +50 → Bob owes Alice 50
#   Carol: +30 (E3) = +30 → Carol owes Alice 30
echo ""
echo "$PAIR" | grep -q "\"other_user_id\":$BID" && ok "Bob appears in balances" || fail "Bob missing"
echo "$PAIR" | grep -q "\"other_user_id\":$CID" && ok "Carol appears in balances" || fail "Carol missing"
echo "$PAIR" | grep -q '"amount":50' && ok "Found expected 50€ (Bob owes Alice)" || fail "expected 50€ for Bob"
echo "$PAIR" | grep -q '"amount":30' && ok "Found expected 30€ (Carol owes Alice)" || fail "expected 30€ for Carol"

bold "6. GET Alice's drill-down WITH Bob"
DRILL=$(curl -s -X GET "$API_URL/households/$HID/expenses/balances/with/$BID" \
  -H "Authorization: Bearer $TOKA")
echo "$DRILL" | python3 -m json.tool 2>/dev/null || echo "$DRILL"

# Should include E1 (I_PAID_FOR_THEM 50), E2 (THEY_PAID_FOR_ME 30), E3 (I_PAID_FOR_THEM 30)
# Should NOT include E4 (Alice not involved) nor Carol-side of E3
NUM_ITEMS=$(echo "$DRILL" | grep -o '"expense_id"' | wc -l | tr -d ' ')
echo ""
echo "Items in drill-down: $NUM_ITEMS (expected 3)"
[ "$NUM_ITEMS" -eq 3 ] && ok "drill-down has 3 items" || fail "expected 3 items, got $NUM_ITEMS"
echo "$DRILL" | grep -q '"description":"Bread (no Alice)"' && fail "E4 leaked into drill-down" || ok "E4 correctly excluded"
echo "$DRILL" | grep -q "I_PAID_FOR_THEM" && ok "found I_PAID_FOR_THEM direction" || fail "missing I_PAID_FOR_THEM"
echo "$DRILL" | grep -q "THEY_PAID_FOR_ME" && ok "found THEY_PAID_FOR_ME direction" || fail "missing THEY_PAID_FOR_ME"

bold "7. Bob settles 50€ to Alice → Bob's pair-wise balance becomes 0"
curl -s -X POST "$API_URL/households/$HID/expenses/settle" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKB" \
  -d "{\"to_user_id\":$AID,\"amount\":50}" > /dev/null
PAIR2=$(curl -s -X GET "$API_URL/households/$HID/expenses/balances/pair-wise" \
  -H "Authorization: Bearer $TOKA")
echo "$PAIR2" | python3 -m json.tool 2>/dev/null || echo "$PAIR2"

echo "$PAIR2" | grep -q "\"other_user_id\":$BID" && fail "Bob still in balances after full settlement" || ok "Bob removed (balance now 0)"
echo "$PAIR2" | grep -q "\"other_user_id\":$CID" && ok "Carol still owes Alice 30" || fail "Carol disappeared"

bold "8. Drill-down Alice↔Bob now includes a THEY_SETTLED row"
DRILL2=$(curl -s -X GET "$API_URL/households/$HID/expenses/balances/with/$BID" \
  -H "Authorization: Bearer $TOKA")
echo "$DRILL2" | python3 -m json.tool 2>/dev/null || echo "$DRILL2"
echo "$DRILL2" | grep -q "THEY_SETTLED" && ok "THEY_SETTLED row present" || fail "missing THEY_SETTLED"

bold "9. Done"
echo "Household ID: $HID"
echo "Tear down with: docker compose down -v"
