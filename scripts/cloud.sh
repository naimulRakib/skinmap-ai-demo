#!/usr/bin/env bash
# Starts the demo in a container (see Dockerfile). If either program stops, the container stops, so the host restarts it.
set -uo pipefail
cd "$(dirname "$0")/.."
VISION_PORT="${VISION_PORT:-8000}"; PORT="${PORT:-3000}"
export SKINMAP_DEMO=true SKINMAP_SHOWCASE=true VISION_LEAN=true VISION_SERVICE_URL="http://127.0.0.1:$VISION_PORT"
export SKINMAP_PUBLIC_URL="${SKINMAP_PUBLIC_URL:-${RENDER_EXTERNAL_URL:-http://localhost:$PORT}}"
(cd services/vision && exec "${PYTHON:-python}" -m uvicorn vision_service.app:app --host 127.0.0.1 --port "$VISION_PORT") &
node --max-old-space-size=192 node_modules/next/dist/bin/next start -p "$PORT" &
trap 'kill $(jobs -p) 2>/dev/null' EXIT INT TERM
wait -n 2>/dev/null || wait
