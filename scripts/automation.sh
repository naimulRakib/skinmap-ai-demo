#!/usr/bin/env bash
# n8n for SkinMap (Docker). The app itself is started separately with `npm run demo`.
#   npm run automation             start; workflows are imported the first time only, so your edits are kept
#   npm run automation -- reset-workflows   import the repo's workflows again (overwrites edits made in n8n)
#   npm run automation -- stop     stop (data is kept)
set -euo pipefail
cd "$(dirname "$0")/../automation/n8n"
dc() { docker compose "$@"; }
if [ "${1:-}" = "stop" ]; then dc stop; exit 0; fi
docker info >/dev/null 2>&1 || { echo "Docker is not running"; exit 1; }

PORT=${SKINMAP_N8N_PORT:-5679}
wait_ready() {
  for _ in $(seq 90); do curl -sf "http://localhost:$PORT/healthz/readiness" >/dev/null && return 0; sleep 1; done
  echo "n8n did not start: docker logs skinmap-n8n"; exit 1
}
dc up -d
wait_ready # the first start creates n8n's database and encryption key, which the import needs

have=$(dc exec -T n8n n8n list:workflow 2>/dev/null || true)
if [ "${1:-}" = "reset-workflows" ] || [[ "$have" != *skinmapSunGuard1* ]]; then
  echo "▸ importing workflows"
  # the MCP credential is written inside the container only (n8n encrypts it), so the key never lands in the repo
  dc exec -T n8n sh -c '
    set -e
    umask 077
    trap "rm -f /tmp/c.json" EXIT
    printf "[{\"id\":\"skinmapMcpBearer\",\"name\":\"SkinMap MCP\",\"type\":\"httpBearerAuth\",\"data\":{\"token\":\"%s\"}}]" "$SKINMAP_API_KEY" > /tmp/c.json
    n8n import:credentials --input=/tmp/c.json
    n8n import:workflow --separate --input=/workflows
    for id in skinmapSunGuard1 skinmapMorning01 skinmapUrgent001; do n8n publish:workflow --id=$id; done'
  dc restart # published workflows become active on start
  wait_ready
fi
echo "▸ n8n ready: http://localhost:$PORT (create the owner account on first visit)"
