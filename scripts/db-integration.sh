#!/usr/bin/env bash
# DB stack checks for verify (Docker + migrate + pgvector + health HTTP).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export DATABASE_URL="${DATABASE_URL:-postgresql://digest:digest@localhost:5432/digest}"
PORT="${VERIFY_PORT:-3001}"

if ! command -v docker >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
  echo "db-integration: docker not available — skipping live DB checks" >&2
  exit 0
fi

echo "db-integration: starting postgres"
docker compose up -d db

TRIES=30
until docker compose exec -T db pg_isready -U digest -d digest >/dev/null 2>&1; do
  TRIES=$((TRIES - 1))
  if [[ "$TRIES" -le 0 ]]; then
    echo "db-integration: database failed to become ready" >&2
    exit 1
  fi
  sleep 1
done

"$ROOT/scripts/migrate.sh"
"$ROOT/scripts/assert-pgvector.sh"

echo "db-integration: starting next on port $PORT"
DATABASE_URL="$DATABASE_URL" pnpm exec next start -p "$PORT" >/tmp/digest-verify-start.log 2>&1 &
SERVER_PID=$!
cleanup() {
  kill "$SERVER_PID" 2>/dev/null || true
  sleep 0.5
  kill -9 "$SERVER_PID" 2>/dev/null || true
  if command -v lsof >/dev/null 2>&1; then
    lsof -ti:"$PORT" | xargs kill -9 2>/dev/null || true
  fi
}
trap cleanup EXIT

TRIES=30
until curl -sf "http://127.0.0.1:${PORT}/api/v1/health" >/tmp/digest-health.json; do
  TRIES=$((TRIES - 1))
  if [[ "$TRIES" -le 0 ]]; then
    echo "db-integration: health endpoint did not respond" >&2
    cat /tmp/digest-verify-start.log >&2 || true
    exit 1
  fi
  sleep 1
done

if ! grep -q '"db":"ok"' /tmp/digest-health.json; then
  echo "db-integration: unexpected health body:" >&2
  cat /tmp/digest-health.json >&2
  exit 1
fi

if ! grep -q '"pgvector":true' /tmp/digest-health.json; then
  echo "db-integration: pgvector not reported true in health" >&2
  cat /tmp/digest-health.json >&2
  exit 1
fi

echo "db-integration: health ok"