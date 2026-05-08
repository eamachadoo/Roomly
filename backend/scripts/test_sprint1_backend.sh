#!/bin/bash

API_URL="http://localhost:8080/api/v1"

echo "=== Roomly Sprint 1 End-to-End Test ==="
echo ""

echo "[1] Registering User..."
REGISTER_RES=$(curl -s -X POST "$API_URL/register" -H "Content-Type: application/json" \
  -d '{"email":"test@roomly.app", "password":"password123", "name":"John Doe"}')
echo "Response: $REGISTER_RES"
echo ""

echo "[2] Logging In..."
LOGIN_RES=$(curl -s -X POST "$API_URL/login" -H "Content-Type: application/json" \
  -d '{"email":"test@roomly.app", "password":"password123"}')
echo "Response: $LOGIN_RES"
TOKEN=$(echo "$LOGIN_RES" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
echo "JWT Token Extracted: ${TOKEN:0:15}..."
echo ""

echo "[3] Customizing Account..."
CUSTOMIZE_RES=$(curl -s -X PUT "$API_URL/account" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"name":"Johnathan Doe", "phone":"+351912345678", "icon_color":"#FF5733"}')
echo "Response: $CUSTOMIZE_RES"
echo ""

echo "[4] Creating a Household..."
HOUSEHOLD_RES=$(curl -s -X POST "$API_URL/households" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"name":"SC25 Dream House", "type":"university", "manage_groceries":true, "manage_chores":true, "manage_debts":true}')
echo "Response: $HOUSEHOLD_RES"
HOUSE_ID=$(echo "$HOUSEHOLD_RES" | grep -o '"id":[0-9]*' | head -n 1 | grep -o '[0-9]*')
echo ""

echo "[5] Registering Second User (Invite Target)..."
curl -s -X POST "$API_URL/register" -H "Content-Type: application/json" \
  -d '{"email":"jane@roomly.app", "password":"password123", "name":"Jane Doe"}' > /dev/null
echo "Second user 'jane@roomly.app' created."
echo ""

echo "[6] Inviting Second User to Household..."
INVITE_RES=$(curl -s -X POST "$API_URL/households/invite" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"household_id\":$HOUSE_ID, \"email_to_invite\":\"jane@roomly.app\"}")
echo "Response: $INVITE_RES"
echo ""

echo "[7] Updating Household Config..."
CONFIG_RES=$(curl -s -X PUT "$API_URL/households/config" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"household_id\":$HOUSE_ID, \"type\":\"family\", \"manage_groceries\":false, \"manage_chores\":false, \"manage_debts\":true}")
echo "Response: $CONFIG_RES"
echo ""

echo "=== Test Completed ==="
