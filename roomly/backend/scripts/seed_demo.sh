#!/bin/bash

API="http://localhost:8080/api/v1"

echo ""
echo "=== Roomly Demo Seed ==="

# ── Aguardar backend ──────────────────────────────────────────────────────────

echo ""
echo "A aguardar o backend..."
until curl -s --max-time 2 -X POST "$API/login" -H "Content-Type: application/json" \
  -d '{}' > /dev/null 2>&1; do
  sleep 2
done
echo "Backend pronto."

# ── Verificar se já foi criado ────────────────────────────────────────────────

EXISTING=$(curl -s -X POST "$API/login" -H "Content-Type: application/json" \
  -d '{"email":"ana@roomly.demo","password":"demo1234"}')

if echo "$EXISTING" | grep -q '"token"'; then
  echo "Demo já existe, a saltar seed."
  echo ""
  exit 0
fi

# ── 1. Registar utilizadores ─────────────────────────────────────────────────

echo ""
echo "[1/8] A registar utilizadores..."

curl -s -X POST "$API/register" -H "Content-Type: application/json" \
  -d '{"email":"ana@roomly.demo","password":"demo1234","name":"Ana Costa"}' > /dev/null

curl -s -X POST "$API/register" -H "Content-Type: application/json" \
  -d '{"email":"bruno@roomly.demo","password":"demo1234","name":"Bruno Silva"}' > /dev/null

curl -s -X POST "$API/register" -H "Content-Type: application/json" \
  -d '{"email":"carlos@roomly.demo","password":"demo1234","name":"Carlos Ferreira"}' > /dev/null

echo "   Criados: ana@roomly.demo, bruno@roomly.demo, carlos@roomly.demo"

# ── 2. Login ─────────────────────────────────────────────────────────────────

echo ""
echo "[2/8] A fazer login..."

TOKEN_ANA=$(curl -s -X POST "$API/login" -H "Content-Type: application/json" \
  -d '{"email":"ana@roomly.demo","password":"demo1234"}' | grep -o '"token":"[^"]*' | cut -d'"' -f4)

TOKEN_BRUNO=$(curl -s -X POST "$API/login" -H "Content-Type: application/json" \
  -d '{"email":"bruno@roomly.demo","password":"demo1234"}' | grep -o '"token":"[^"]*' | cut -d'"' -f4)

TOKEN_CARLOS=$(curl -s -X POST "$API/login" -H "Content-Type: application/json" \
  -d '{"email":"carlos@roomly.demo","password":"demo1234"}' | grep -o '"token":"[^"]*' | cut -d'"' -f4)

if [ -z "$TOKEN_ANA" ] || [ -z "$TOKEN_BRUNO" ] || [ -z "$TOKEN_CARLOS" ]; then
  echo "   ERRO: falha no login."
  exit 1
fi

ANA_ID=$(curl -s "$API/me" -H "Authorization: Bearer $TOKEN_ANA" | grep -o '"user_id":[0-9]*' | grep -o '[0-9]*')
BRUNO_ID=$(curl -s "$API/me" -H "Authorization: Bearer $TOKEN_BRUNO" | grep -o '"user_id":[0-9]*' | grep -o '[0-9]*')
CARLOS_ID=$(curl -s "$API/me" -H "Authorization: Bearer $TOKEN_CARLOS" | grep -o '"user_id":[0-9]*' | grep -o '[0-9]*')

echo "   IDs: Ana=$ANA_ID Bruno=$BRUNO_ID Carlos=$CARLOS_ID"

# ── 3. Criar household ────────────────────────────────────────────────────────

echo ""
echo "[3/8] A criar household..."

HOUSEHOLD_RES=$(curl -s -X POST "$API/households" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" \
  -d '{"name":"Casa dos Colegas","type":"university","manage_groceries":true,"manage_chores":true,"manage_debts":true}')

HOUSE_ID=$(echo "$HOUSEHOLD_RES" | grep -o '"id":[0-9]*' | head -n 1 | grep -o '[0-9]*')

if [ -z "$HOUSE_ID" ]; then
  echo "   ERRO: falha ao criar household. Resposta: $HOUSEHOLD_RES"
  exit 1
fi

echo "   Household criada: id=$HOUSE_ID"

# ── 4. Convidar membros ───────────────────────────────────────────────────────

echo ""
echo "[4/8] A convidar membros..."

curl -s -X POST "$API/households/$HOUSE_ID/invite" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" \
  -d '{"email_to_invite":"bruno@roomly.demo"}' > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/invite" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" \
  -d '{"email_to_invite":"carlos@roomly.demo"}' > /dev/null

echo "   Bruno e Carlos adicionados."

# ── 5. Criar tarefas ─────────────────────────────────────────────────────────

echo ""
echo "[5/8] A criar tarefas..."

curl -s -X POST "$API/households/$HOUSE_ID/chores" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" \
  -d '{"name":"Limpar casa de banho","description":"Incluindo sanita, lavatório e chão","difficulty":3,"frequency":"WEEKLY","times_per_period":1,"icon":"sparkles"}' > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/chores" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" \
  -d '{"name":"Aspirar e limpar sala","description":"Aspirar tapete e limpar o pó","difficulty":2,"frequency":"WEEKLY","times_per_period":2,"icon":"sparkles"}' > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/chores" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" \
  -d '{"name":"Lavar louça","description":"Lavar e arrumar","difficulty":1,"frequency":"WEEKLY","times_per_period":3,"icon":"sparkles"}' > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/chores" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" \
  -d '{"name":"Tirar o lixo","description":"Lixo comum e reciclagem","difficulty":1,"frequency":"WEEKLY","times_per_period":2,"icon":"sparkles"}' > /dev/null

echo "   4 tarefas criadas."

# ── 6. Gerar schedules e completar tarefas ───────────────────────────────────

echo ""
echo "[6/8] A gerar schedules das últimas semanas..."

# Completa assignments de uma semana — usa python3 para parsear JSON
complete_assignments() {
  local WEEK=$1
  local SKIP_LAST=$2  # se 1, deixa o último assignment por completar

  SCHED=$(curl -s -X POST "$API/households/$HOUSE_ID/chores/schedule/generate?week=$WEEK" \
    -H "Authorization: Bearer $TOKEN_ANA")

  echo "$SCHED" > /tmp/roomly_sched.json

  python3 - << PYEOF
import json, sys

with open('/tmp/roomly_sched.json') as f:
    data = json.load(f)

assignments = data.get('assignments', [])
skip_last = $SKIP_LAST
total = len(assignments)

for i, a in enumerate(assignments):
    if skip_last and i >= total - 1:
        break
    print(f"{a['id']} {a['assigned_to_user_id']}")
PYEOF
}

# Helper para obter token pelo user_id
token_for() {
  local UID=$1
  if [ "$UID" = "$ANA_ID" ]; then echo "$TOKEN_ANA"
  elif [ "$UID" = "$BRUNO_ID" ]; then echo "$TOKEN_BRUNO"
  else echo "$TOKEN_CARLOS"
  fi
}

for WEEK in "2026-W20" "2026-W21" "2026-W22" "2026-W23"; do
  echo "   Semana $WEEK..."
  # Semana W23 = semana passada, deixa 2 por completar para parecer realista
  SKIP=0
  [ "$WEEK" = "2026-W23" ] && SKIP=1

  while IFS=' ' read -r ASSIGN_ID USER_ID; do
    [ -z "$ASSIGN_ID" ] && continue
    TOK=$(token_for "$USER_ID")
    curl -s -X POST "$API/households/$HOUSE_ID/chores/assignments/$ASSIGN_ID/complete" \
      -H "Authorization: Bearer $TOK" > /dev/null
  done < <(complete_assignments "$WEEK" "$SKIP")
done

# Semana atual — gera mas não completa nada (tarefas pendentes)
curl -s -X POST "$API/households/$HOUSE_ID/chores/schedule/generate?week=2026-W24" \
  -H "Authorization: Bearer $TOKEN_ANA" > /dev/null

echo "   Schedules gerados e tarefas completadas."

# ── 7. Criar despesas históricas ─────────────────────────────────────────────

echo ""
echo "[7/8] A criar despesas..."

# Mês passado
curl -s -X POST "$API/households/$HOUSE_ID/expenses" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" \
  -d "{\"paid_by_user_id\":$ANA_ID,\"amount\":94.30,\"description\":\"Supermercado\",\"split_among_user_ids\":[$ANA_ID,$BRUNO_ID,$CARLOS_ID]}" > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/expenses" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_BRUNO" \
  -d "{\"paid_by_user_id\":$BRUNO_ID,\"amount\":63.20,\"description\":\"Água e Eletricidade\",\"split_among_user_ids\":[$ANA_ID,$BRUNO_ID,$CARLOS_ID]}" > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/expenses" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_CARLOS" \
  -d "{\"paid_by_user_id\":$CARLOS_ID,\"amount\":14.99,\"description\":\"Netflix\",\"split_among_user_ids\":[$ANA_ID,$BRUNO_ID,$CARLOS_ID]}" > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/expenses" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" \
  -d "{\"paid_by_user_id\":$ANA_ID,\"amount\":38.50,\"description\":\"Produtos de limpeza\",\"split_among_user_ids\":[$ANA_ID,$BRUNO_ID,$CARLOS_ID]}" > /dev/null

# Este mês
curl -s -X POST "$API/households/$HOUSE_ID/expenses" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_BRUNO" \
  -d "{\"paid_by_user_id\":$BRUNO_ID,\"amount\":87.50,\"description\":\"Supermercado\",\"split_among_user_ids\":[$ANA_ID,$BRUNO_ID,$CARLOS_ID]}" > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/expenses" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_CARLOS" \
  -d "{\"paid_by_user_id\":$CARLOS_ID,\"amount\":58.40,\"description\":\"Gás\",\"split_among_user_ids\":[$ANA_ID,$BRUNO_ID,$CARLOS_ID]}" > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/expenses" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" \
  -d "{\"paid_by_user_id\":$ANA_ID,\"amount\":22.00,\"description\":\"Papel higiénico e detergentes\",\"split_among_user_ids\":[$ANA_ID,$BRUNO_ID,$CARLOS_ID]}" > /dev/null

echo "   7 despesas criadas."

# ── 8. Lista de compras ───────────────────────────────────────────────────────

echo ""
echo "[8/8] A criar lista de compras..."

curl -s -X POST "$API/households/$HOUSE_ID/shopping" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" \
  -d '{"name":"Leite","quantity":"2x","is_personal":false}' > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/shopping" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" \
  -d '{"name":"Pão de forma","quantity":"1x","is_personal":false}' > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/shopping" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_BRUNO" \
  -d '{"name":"Ovos","quantity":"12","is_personal":false}' > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/shopping" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_BRUNO" \
  -d '{"name":"Detergente da louça","quantity":"1x","is_personal":false}' > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/shopping" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_CARLOS" \
  -d '{"name":"Papel higiénico","quantity":"12 rolos","is_personal":false}' > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/shopping" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_CARLOS" \
  -d '{"name":"Amaciador","quantity":"1x","is_personal":false}' > /dev/null

echo "   6 itens adicionados."

# ── Gerar código de convite ───────────────────────────────────────────────────

INVITE_RES=$(curl -s -X POST "$API/households/$HOUSE_ID/invite-code" \
  -H "Authorization: Bearer $TOKEN_ANA")
INVITE_CODE=$(echo "$INVITE_RES" | grep -o '"code":"[^"]*' | cut -d'"' -f4)

# ── Sumário ───────────────────────────────────────────────────────────────────

echo ""
echo "========================================"
echo "   ROOMLY DEMO — PRONTO"
echo "========================================"
echo ""
echo "  Household : Casa dos Colegas (id=$HOUSE_ID)"
echo ""
echo "  Contas:"
echo "    ana@roomly.demo    / demo1234  (dono)"
echo "    bruno@roomly.demo  / demo1234"
echo "    carlos@roomly.demo / demo1234"
echo ""
if [ -n "$INVITE_CODE" ]; then
  echo "  ┌─────────────────────────────┐"
  echo "  │  CONVITE: $INVITE_CODE       │"
  echo "  └─────────────────────────────┘"
  echo "  (corre ./backend/scripts/show_invite.sh para janela grande)"
fi
echo ""
