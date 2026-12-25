#!/usr/bin/env bash
# One command for the investor demo: vision service (:8000), probe simulator (:8765) and the app (:3000).
#   npm run demo            build (if needed) and start everything; Ctrl-C stops all of it
#   npm run demo -- --dev   use `next dev` instead of a production build
set -uo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD
LOGS="$ROOT/.demo-logs"; mkdir -p "$LOGS"
PIDS=()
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
for port in 3000 8000 8765; do
  lsof -nP -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1 && die "port $port is already in use (another demo running?)"
done
node scripts/setup-mediapipe.mjs >/dev/null || die "could not prepare the MediaPipe face model"

# urgent-review events go to the SkinMap n8n (npm run automation); harmless when it is not running
export SKINMAP_DEMO="${SKINMAP_DEMO-true}" # personas, demo portal logins, free premium unlock
export N8N_WEBHOOK_URL="${N8N_WEBHOOK_URL-http://localhost:5679/webhook/skinmap-review}"

# ── services ─────────────────────────────────────────────────────────────────
say "vision service  → http://127.0.0.1:8000/health"
(cd services/vision && exec .venv/bin/uvicorn vision_service.app:app --port 8000 >"$LOGS/vision.log" 2>&1) & PIDS+=($!)
say "probe simulator → ws://localhost:8765"
(cd services/device-sim && exec .venv/bin/python -m device_sim >"$LOGS/simulator.log" 2>&1) & PIDS+=($!)

if [ "${1:-}" = "--dev" ]; then
  say "app (dev mode)"
  (exec npx next dev -p 3000 >"$LOGS/app.log" 2>&1) & PIDS+=($!)
else
  if [ ! -f .next/BUILD_ID ] || [ -n "$(find src public packages -newer .next/BUILD_ID -type f -print -quit 2>/dev/null)" ]; then
    say "building the app (first run or sources changed)…"
    npm run build >"$LOGS/build.log" 2>&1 || npm run build >"$LOGS/build.log" 2>&1 || die "build failed: see $LOGS/build.log"
  fi
  say "app (production build)"
  (exec npx next start -p 3000 >"$LOGS/app.log" 2>&1) & PIDS+=($!)
fi

# ── wait until everything answers ────────────────────────────────────────────
ok=0
for _ in $(seq 1 60); do
  a=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/bn/onboarding || true)
  v=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8000/health || true)
  if [ "$a" = "200" ] && [ "$v" = "200" ]; then ok=1; break; fi
  sleep 1
done
[ $ok = 1 ] || die "services did not come up: see $LOGS/*.log"
models=$(curl -s http://127.0.0.1:8000/health)
echo
say "READY  →  open http://localhost:3000/bn  in Chrome (camera needs localhost/https; Bluetooth needs Chrome, not iPhone)"
echo "  vision models: $models"
echo "  doctor portal: http://localhost:3000/bn/doctor   ·   API: curl -H \"x-api-key: ${CLINIC_API_KEY:-demo-clinic-key}\" http://localhost:3000/api/v1/stats"
echo "  expert labelling: http://localhost:3000/bn/label   ·   demo button, or an expert account approved by an admin"
echo "  press D in the app for the Demo Director · logs in $LOGS · Ctrl-C to stop"
wait
