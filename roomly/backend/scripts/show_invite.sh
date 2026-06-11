#!/bin/bash

API="http://localhost:8080/api/v1"

TOKEN=$(curl -s -X POST "$API/login" -H "Content-Type: application/json" \
  -d '{"email":"ana@roomly.demo","password":"demo1234"}' | grep -o '"token":"[^"]*' | cut -d'"' -f4)

if [ -z "$TOKEN" ]; then
  echo "ERRO: backend não está a correr ou os dados demo não foram criados."
  exit 1
fi

HOUSE_ID=$(curl -s "$API/households" -H "Authorization: Bearer $TOKEN" \
  | grep -o '"id":[0-9]*' | head -n 1 | grep -o '[0-9]*')

RES=$(curl -s -X POST "$API/households/$HOUSE_ID/invite-code" \
  -H "Authorization: Bearer $TOKEN")

CODE=$(echo "$RES" | grep -o '"code":"[^"]*' | cut -d'"' -f4)

if [ -z "$CODE" ]; then
  echo "ERRO: não foi possível gerar o código."
  echo "Resposta: $RES"
  exit 1
fi

HTML="/tmp/roomly_invite.html"

cat > "$HTML" << EOF
<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="utf-8">
  <meta http-equiv="refresh" content="55;url=">
  <title>Roomly — Código de Convite</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      background: #0f1923;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100vh;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .label {
      color: #6b7a8d;
      font-size: 18px;
      letter-spacing: 3px;
      text-transform: uppercase;
      margin-bottom: 24px;
    }
    .household {
      color: #ffffff;
      font-size: 26px;
      font-weight: 600;
      margin-bottom: 48px;
    }
    .code {
      color: #3ec7b9;
      font-size: 140px;
      font-weight: 800;
      letter-spacing: 24px;
      text-indent: 24px;
      line-height: 1;
    }
    .hint {
      color: #4a5568;
      font-size: 15px;
      margin-top: 48px;
      letter-spacing: 1px;
    }
    .dot {
      display: inline-block;
      width: 8px;
      height: 8px;
      background: #3ec7b9;
      border-radius: 50%;
      margin-right: 8px;
      animation: pulse 2s infinite;
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.3; }
    }
  </style>
</head>
<body>
  <div class="label">Código de convite</div>
  <div class="household">Casa dos Colegas</div>
  <div class="code">$CODE</div>
  <div class="hint"><span class="dot"></span>Válido por ~60 segundos · A página renova automaticamente</div>
</body>
</html>
EOF

open "$HTML"
echo "Código: $CODE"
