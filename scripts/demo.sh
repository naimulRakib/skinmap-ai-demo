#!/usr/bin/env bash
# One command for the investor demo: vision service (:8000), probe simulator (:8765) and the app (:3000).
#   npm run demo            build (if needed) and start everything; Ctrl-C stops all of it
#   npm run demo -- --dev   use `next dev` instead of a production build
set -uo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD
LOGS="$ROOT/.demo-logs"; mkdir -p "$LOGS"
PIDS=()
PORT="${PORT:-3000}"; PAY_PORT=$((PORT + 99))   # PORT=3100 npm run demo, when 3000 is taken
say()  { printf '\033[1;36m▸ %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m! %s\033[0m\n' "$*"; }
die()  { printf '\033[1;31m✗ %s\033[0m\n' "$*"; exit 1; }
cleanup() { say "stopping demo"; for p in "${PIDS[@]:-}"; do kill "$p" 2>/dev/null; done; wait 2>/dev/null; }
trap cleanup EXIT INT TERM

# ── preflight ────────────────────────────────────────────────────────────────
[ -d node_modules ] || die "run: npm install"
[ -x services/vision/.venv/bin/uvicorn ] || die "vision service not set up: cd services/vision && python3 -m venv .venv && .venv/bin/pip install -e '.[dev]' onnxruntime"
[ -x services/device-sim/.venv/bin/python ] || die "simulator not set up: cd services/device-sim && python3 -m venv .venv && .venv/bin/pip install -e '.[dev]'"
[ -f services/vision/models/acne.onnx ]    || warn "no acne model: scans will not count lesions (see ml/README.md)"
[ -f services/vision/models/wrinkle.onnx ] || warn "no wrinkle model: scans will not show wrinkles (see ml/README.md)"
for port in $PORT $PAY_PORT 8000 8765; do
  lsof -nP -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1 && die "port $port is already in use. Another demo? If it is only 3000, run: PORT=3100 npm run demo"
done
node scripts/setup-mediapipe.mjs >/dev/null || die "could not prepare the MediaPipe face model"

# urgent-review events go to the SkinMap n8n (npm run automation); harmless when it is not running
export SKINMAP_DEMO="${SKINMAP_DEMO-true}" # personas, demo portal logins, free premium unlock
# the showcase has its own folder: nothing in .data or .dataset is read or changed, and demo:reset removes all of it
export SKINMAP_SHOWCASE=true SKINMAP_DATA_DIR="$ROOT/.demo-data/app" SKINMAP_DATASET_DIR="$ROOT/.demo-data/dataset" SKINMAP_PUBLIC_URL="${SKINMAP_PUBLIC_URL:-http://localhost:$PORT}"
# always the stand-in payment page, even when .env.local holds real merchant credentials
export BKASH_BASE_URL="http://127.0.0.1:$PAY_PORT/v2/tokenized-checkout" BKASH_USERNAME=demo BKASH_PASSWORD=demo BKASH_APP_KEY=demo BKASH_APP_SECRET=demo
export N8N_WEBHOOK_URL="${N8N_WEBHOOK_URL-http://localhost:5679/webhook/skinmap-review}"

# ── services ─────────────────────────────────────────────────────────────────
say "demo payment page (stand-in for bKash)"
node scripts/demo-bkash.mjs "$PAY_PORT" >"$LOGS/payment.log" 2>&1 & PIDS+=($!)
if [ ! -f "$SKINMAP_DATASET_DIR/index.json" ]; then
  if [ -x ml/.venv/bin/python ]; then say "drawing the synthetic face set"; ml/.venv/bin/python ml/tools/synth_bd.py --out "$SKINMAP_DATASET_DIR" || warn "no synthetic face set: the labelling page shows 6 drawn samples only"
  else warn "ml/.venv missing: the labelling page shows 6 drawn samples only"; fi
fi
say "vision service  → http://127.0.0.1:8000/health"
(cd services/vision && exec .venv/bin/uvicorn vision_service.app:app --port 8000 >"$LOGS/vision.log" 2>&1) & PIDS+=($!)
say "probe simulator → ws://localhost:8765"
(cd services/device-sim && exec .venv/bin/python -m device_sim >"$LOGS/simulator.log" 2>&1) & PIDS+=($!)

if [ "${1:-}" = "--dev" ]; then
  say "app (dev mode)"
  (exec npx next dev -p "$PORT" >"$LOGS/app.log" 2>&1) & PIDS+=($!)
else
  if [ ! -f .next/BUILD_ID ] || [ -n "$(find src public packages -newer .next/BUILD_ID -type f -print -quit 2>/dev/null)" ]; then
    say "building the app (first run or sources changed)…"
    npm run build >"$LOGS/build.log" 2>&1 || npm run build >"$LOGS/build.log" 2>&1 || die "build failed: see $LOGS/build.log"
  fi
  say "app (production build)"
  (exec npx next start -p "$PORT" >"$LOGS/app.log" 2>&1) & PIDS+=($!)
fi

# ── wait until everything answers ────────────────────────────────────────────
ok=0
for _ in $(seq 1 60); do
  a=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:$PORT/bn/onboarding || true)
  v=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8000/health || true)
  if [ "$a" = "200" ] && [ "$v" = "200" ]; then ok=1; break; fi
  sleep 1
done
[ $ok = 1 ] || die "services did not come up: see $LOGS/*.log"
ADMIN="$ROOT/.demo-data/admin.txt"
if [ ! -f "$ADMIN" ]; then
  (umask 077; node --no-warnings scripts/create-admin.mts admin@example.com "Demo admin" >"$ADMIN") || { rm -f "$ADMIN"; warn "no demo admin"; }
fi
models=$(curl -s http://127.0.0.1:8000/health)
echo
say "READY  →  open http://localhost:$PORT/bn  in Chrome (camera needs localhost/https; Bluetooth needs Chrome, not iPhone)"
echo "  vision models: $models"
echo "  doctor portal: http://localhost:$PORT/bn/doctor   ·   API: curl -H \"x-api-key: ${CLINIC_API_KEY:-demo-clinic-key}\" http://localhost:$PORT/api/v1/stats"
echo "  expert labelling: http://localhost:$PORT/bn/label   ·   demo button, or an expert account approved by an admin"
echo "  admin:         http://localhost:$PORT/bn/admin   ·   $(grep -E "login:|password:" "$ADMIN" 2>/dev/null | tr -s " " | tr "\n" " ")"
echo "  Any MCP assistant on this data, e.g. Claude Code:  SKINMAP_URL=http://localhost:$PORT claude"
echo "  $(node --no-warnings scripts/ai-status.mts)"
echo "  press D in the app for the Demo Director · logs in $LOGS · Ctrl-C to stop"
wait
