#!/bin/bash

API_URL="http://localhost:8080/api/v1"

echo "=== Roomly Sprint 2 End-to-End Test ==="
echo ""

echo "[1] Registering User 1..."
REGISTER_RES1=$(curl -s -X POST "$API_URL/register" -H "Content-Type: application/json" \
  -d '{"email":"sprint2_1@roomly.app", "password":"password123", "name":"Alice Sprint"}')
echo "Response: $REGISTER_RES1"
echo ""

echo "[2] Logging In User 1..."
LOGIN_RES1=$(curl -s -X POST "$API_URL/login" -H "Content-Type: application/json" \
  -d '{"email":"sprint2_1@roomly.app", "password":"password123"}')
echo "Response: $LOGIN_RES1"
TOKEN1=$(echo "$LOGIN_RES1" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
USER1_ID=$(echo "$LOGIN_RES1" | grep -o '"id":[0-9]*' | head -n 1 | grep -o '[0-9]*')
echo "JWT Token 1 Extracted: ${TOKEN1:0:15}..."
echo "User 1 ID Extracted: $USER1_ID"
echo ""

echo "[3] Creating a Household..."
HOUSEHOLD_RES=$(curl -s -X POST "$API_URL/households" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d '{"name":"Sprint 2 House", "type":"university", "manage_groceries":true, "manage_chores":true, "manage_debts":true}')
echo "Response: $HOUSEHOLD_RES"
HOUSE_ID=$(echo "$HOUSEHOLD_RES" | grep -o '"id":[0-9]*' | head -n 1 | grep -o '[0-9]*')
echo "Household ID Extracted: $HOUSE_ID"
echo ""

echo "[4] Registering User 2..."
REGISTER_RES2=$(curl -s -X POST "$API_URL/register" -H "Content-Type: application/json" \
  -d '{"email":"sprint2_2@roomly.app", "password":"password123", "name":"Bob Sprint"}')
echo "Response: $REGISTER_RES2"
USER2_ID=$(echo "$REGISTER_RES2" | grep -o '"id":[0-9]*' | head -n 1 | grep -o '[0-9]*')
echo "User 2 ID Extracted: $USER2_ID"
echo ""

echo "[5] Inviting User 2 to Household..."
INVITE_RES=$(curl -s -X POST "$API_URL/households/invite" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d "{\"household_id\":$HOUSE_ID, \"email_to_invite\":\"sprint2_2@roomly.app\"}")
echo "Response: $INVITE_RES"
echo ""

echo "[6] Creating a Chore..."
CREATE_CHORE_RES=$(curl -s -X POST "$API_URL/chores" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d "{\"household_id\":$HOUSE_ID, \"name\":\"Clean the kitchen\", \"description\":\"Wipe counters and mop floor\", \"difficulty\":3}")
echo "Response: $CREATE_CHORE_RES"
echo ""

echo "[7] Fetching Household Chores..."
GET_CHORES_RES=$(curl -s -X POST "$API_URL/chores/household" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d "{\"household_id\":$HOUSE_ID}")
echo "Response: $GET_CHORES_RES"
echo ""

echo "[8] Generating Chore Schedule..."
GEN_SCHEDULE_RES=$(curl -s -X POST "$API_URL/chores/schedule/generate" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d "{\"household_id\":$HOUSE_ID, \"week\":\"2026-W20\"}")
echo "Response: $GEN_SCHEDULE_RES"
echo ""

echo "[9] Logging an Expense..."
LOG_EXPENSE_RES=$(curl -s -X POST "$API_URL/expenses" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d "{\"household_id\":$HOUSE_ID, \"paid_by_user_id\":${USER1_ID:-1}, \"amount\":45.50, \"description\":\"Groceries\", \"date\":\"2026-05-08\", \"split_among_user_ids\":[${USER1_ID:-1}, ${USER2_ID:-2}]}")
echo "Response: $LOG_EXPENSE_RES"
echo ""

echo "[10] Fetching Household Balances..."
GET_BALANCES_RES=$(curl -s -X POST "$API_URL/expenses/balances" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN1" \
  -d "{\"household_id\":$HOUSE_ID}")
echo "Response: $GET_BALANCES_RES"
echo ""

echo "=== Test Completed ==="
