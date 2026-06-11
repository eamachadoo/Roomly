#!/bin/bash

# Gera um novo código de convite para a household de demo.
# Corre isto sempre que precisares de mostrar o código durante a demo.

API="http://localhost:8080/api/v1"

TOKEN=$(curl -s -X POST "$API/login" -H "Content-Type: application/json" \
  -d '{"email":"ana@roomly.demo","password":"demo1234"}' | grep -o '"token":"[^"]*' | cut -d'"' -f4)

if [ -z "$TOKEN" ]; then
  echo "ERRO: não foi possível fazer login. O backend está a correr?"
  exit 1
fi

HOUSE_ID=$(curl -s "$API/households" -H "Authorization: Bearer $TOKEN" \
  | grep -o '"id":[0-9]*' | head -n 1 | grep -o '[0-9]*')

if [ -z "$HOUSE_ID" ]; then
  echo "ERRO: household não encontrada. Corre seed_demo.sh primeiro."
  exit 1
fi

RES=$(curl -s -X POST "$API/households/$HOUSE_ID/invite-code" \
  -H "Authorization: Bearer $TOKEN")

CODE=$(echo "$RES" | grep -o '"code":"[^"]*' | cut -d'"' -f4)
EXPIRES=$(echo "$RES" | grep -o '"expires_at":"[^"]*' | cut -d'"' -f4)

echo ""
echo "  ┌─────────────────────────────────┐"
echo "  │  CÓDIGO DE CONVITE: $CODE  │"
echo "  │  Expira: $EXPIRES  │"
echo "  └─────────────────────────────────┘"
echo ""
