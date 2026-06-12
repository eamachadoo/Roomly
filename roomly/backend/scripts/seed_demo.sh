#!/bin/bash

API="http://localhost:8080/api/v1"

echo ""
echo "=== Roomly Demo Seed ==="

# ── Aguardar backend e base de dados ─────────────────────────────────────────

echo ""
echo "A aguardar o backend e a base de dados..."
until curl -s --max-time 2 -X POST "$API/login" -H "Content-Type: application/json" \
  -d '{"email":"probe@test.com","password":"probe"}' 2>/dev/null | grep -q '"error"'; do
  sleep 2
done
echo "Backend pronto."

# ── Verificar se já foi criado ────────────────────────────────────────────────

EXISTING=$(curl -s -X POST "$API/login" -H "Content-Type: application/json" \
  -d '{"email":"ana@roomly.demo","password":"demo1234"}')

if echo "$EXISTING" | grep -q '"token"'; then
  TOKEN_ANA=$(echo "$EXISTING" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
  HOUSE_ID=$(curl -s "$API/households" -H "Authorization: Bearer $TOKEN_ANA" \
    | grep -o '"id":[0-9]*' | head -n 1 | grep -o '[0-9]*')
  echo "Demo já existe (household id=$HOUSE_ID)."
  echo "(corre ./backend/scripts/show_invite.sh para o código de convite)"
  exit 0
fi

# ── 1. Registar utilizadores ──────────────────────────────────────────────────

echo ""
echo "[1/7] A registar utilizadores..."

curl -s -X POST "$API/register" -H "Content-Type: application/json" \
  -d '{"email":"ana@roomly.demo","password":"demo1234","phone":"+351910000001"}' > /dev/null

curl -s -X POST "$API/register" -H "Content-Type: application/json" \
  -d '{"email":"bruno@roomly.demo","password":"demo1234","phone":"+351910000002"}' > /dev/null

curl -s -X POST "$API/register" -H "Content-Type: application/json" \
  -d '{"email":"carlos@roomly.demo","password":"demo1234","phone":"+351910000003"}' > /dev/null

echo "   ana@roomly.demo, bruno@roomly.demo, carlos@roomly.demo"

# ── 2. Obter tokens (necessários para criar dados) ────────────────────────────

echo ""
echo "[2/7] A obter tokens internos para criar os dados..."

TOKEN_ANA=$(curl -s -X POST "$API/login" -H "Content-Type: application/json" \
  -d '{"email":"ana@roomly.demo","password":"demo1234"}' | grep -o '"token":"[^"]*' | cut -d'"' -f4)

TOKEN_BRUNO=$(curl -s -X POST "$API/login" -H "Content-Type: application/json" \
  -d '{"email":"bruno@roomly.demo","password":"demo1234"}' | grep -o '"token":"[^"]*' | cut -d'"' -f4)

TOKEN_CARLOS=$(curl -s -X POST "$API/login" -H "Content-Type: application/json" \
  -d '{"email":"carlos@roomly.demo","password":"demo1234"}' | grep -o '"token":"[^"]*' | cut -d'"' -f4)

if [ -z "$TOKEN_ANA" ] || [ -z "$TOKEN_BRUNO" ] || [ -z "$TOKEN_CARLOS" ]; then
  echo "   AVISO: não foi possível criar os dados de demo (tokens em falta)."
  echo "   O backend arrancou na mesma. Corre './backend/scripts/seed_demo.sh' manualmente mais tarde."
  exit 0
fi

ANA_ID=$(curl -s "$API/me" -H "Authorization: Bearer $TOKEN_ANA" | grep -o '"user_id":[0-9]*' | grep -o '[0-9]*')
BRUNO_ID=$(curl -s "$API/me" -H "Authorization: Bearer $TOKEN_BRUNO" | grep -o '"user_id":[0-9]*' | grep -o '[0-9]*')
CARLOS_ID=$(curl -s "$API/me" -H "Authorization: Bearer $TOKEN_CARLOS" | grep -o '"user_id":[0-9]*' | grep -o '[0-9]*')

curl -s -X PUT "$API/account" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" \
  -d '{"name":"Ana Costa","phone":"+351910000001"}' > /dev/null

curl -s -X PUT "$API/account" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_BRUNO" \
  -d '{"name":"Bruno Silva","phone":"+351910000002"}' > /dev/null

curl -s -X PUT "$API/account" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_CARLOS" \
  -d '{"name":"Carlos Ferreira","phone":"+351910000003"}' > /dev/null

echo "   Tokens obtidos e nomes definidos (IDs: Ana=$ANA_ID Bruno=$BRUNO_ID Carlos=$CARLOS_ID)"

# ── 3. Criar household e convidar membros ─────────────────────────────────────

echo ""
echo "[3/7] A criar household..."

HOUSEHOLD_RES=$(curl -s -X POST "$API/households" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" \
  -d '{"name":"Casa dos Colegas","type":"university","manage_groceries":true,"manage_chores":true,"manage_debts":true}')

HOUSE_ID=$(echo "$HOUSEHOLD_RES" | grep -o '"id":[0-9]*' | head -n 1 | grep -o '[0-9]*')

if [ -z "$HOUSE_ID" ]; then
  echo "   AVISO: falha ao criar household."
  exit 0
fi

curl -s -X POST "$API/households/$HOUSE_ID/invite" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" -d '{"email_to_invite":"bruno@roomly.demo"}' > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/invite" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_ANA" -d '{"email_to_invite":"carlos@roomly.demo"}' > /dev/null

echo "   Household criada (id=$HOUSE_ID) com Ana, Bruno e Carlos."

# ── 4. Criar tarefas e schedules ──────────────────────────────────────────────

echo ""
echo "[4/7] A criar tarefas e schedules..."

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

token_for() {
  local UID=$1
  if [ "$UID" = "$ANA_ID" ]; then echo "$TOKEN_ANA"
  elif [ "$UID" = "$BRUNO_ID" ]; then echo "$TOKEN_BRUNO"
  else echo "$TOKEN_CARLOS"
  fi
}

complete_week() {
  local WEEK=$1
  local SKIP_LAST=$2
  SCHED=$(curl -s -X POST "$API/households/$HOUSE_ID/chores/schedule/generate?week=$WEEK" \
    -H "Authorization: Bearer $TOKEN_ANA")
  echo "$SCHED" > /tmp/roomly_sched.json
  python3 - << PYEOF
import json
try:
    with open('/tmp/roomly_sched.json') as f:
        data = json.load(f)
    assignments = data.get('assignments', [])
    skip_last = $SKIP_LAST
    total = len(assignments)
    for i, a in enumerate(assignments):
        if skip_last and i >= total - 1:
            break
        print(f"{a['id']} {a['assigned_to_user_id']}")
except:
    pass
PYEOF
}

for WEEK in "2026-W20" "2026-W21" "2026-W22" "2026-W23"; do
  SKIP=0
  [ "$WEEK" = "2026-W23" ] && SKIP=1
  while IFS=' ' read -r ASSIGN_ID USER_ID; do
    [ -z "$ASSIGN_ID" ] && continue
    TOK=$(token_for "$USER_ID")
    curl -s -X POST "$API/households/$HOUSE_ID/chores/assignments/$ASSIGN_ID/complete" \
      -H "Authorization: Bearer $TOK" > /dev/null
  done < <(complete_week "$WEEK" "$SKIP")
done

curl -s -X POST "$API/households/$HOUSE_ID/chores/schedule/generate?week=2026-W24" \
  -H "Authorization: Bearer $TOKEN_ANA" > /dev/null

echo "   Tarefas e schedules criados."

# ── 5. Criar despesas ─────────────────────────────────────────────────────────

echo ""
echo "[5/7] A criar despesas..."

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
  -d "{\"paid_by_user_id\":$ANA_ID,\"amount\":87.50,\"description\":\"Supermercado\",\"split_among_user_ids\":[$ANA_ID,$BRUNO_ID,$CARLOS_ID]}" > /dev/null

curl -s -X POST "$API/households/$HOUSE_ID/expenses" -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN_CARLOS" \
  -d "{\"paid_by_user_id\":$CARLOS_ID,\"amount\":58.40,\"description\":\"Gás\",\"split_among_user_ids\":[$ANA_ID,$BRUNO_ID,$CARLOS_ID]}" > /dev/null

echo "   5 despesas criadas."

# ── 6. Lista de compras ───────────────────────────────────────────────────────

echo ""
echo "[6/7] A criar lista de compras..."

for ITEM in \
  '{"name":"Leite","quantity":"2x","is_personal":false}' \
  '{"name":"Pão de forma","quantity":"1x","is_personal":false}' \
  '{"name":"Ovos","quantity":"12","is_personal":false}' \
  '{"name":"Detergente da louça","quantity":"1x","is_personal":false}' \
  '{"name":"Papel higiénico","quantity":"12 rolos","is_personal":false}'; do
  curl -s -X POST "$API/households/$HOUSE_ID/shopping" -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN_ANA" -d "$ITEM" > /dev/null
done

echo "   5 itens adicionados."

# ── 7. Gerar código de convite ────────────────────────────────────────────────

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
echo "  Contas existentes (só para referência interna):"
echo "    ana@roomly.demo / bruno@roomly.demo / carlos@roomly.demo"
echo ""
if [ -n "$INVITE_CODE" ]; then
  echo "  ┌─────────────────────────────┐"
  echo "  │  CONVITE: $INVITE_CODE       │"
  echo "  └─────────────────────────────┘"
fi
echo "  Corre ./backend/scripts/show_invite.sh para janela grande."
echo ""
