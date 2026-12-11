#!/usr/bin/env bash
# SQLite stack checks for verify (Next health HTTP).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

PORT="${VERIFY_PORT:-3001}"

echo "db-integration: starting next on port $PORT"
DIGEST_DATA_DIR="${DIGEST_DATA_DIR:-$ROOT/data-verify}"
DIGEST_DATA_DIR="$DIGEST_DATA_DIR" pnpm exec next start -p "$PORT" >/tmp/digest-verify-start.log 2>&1 &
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

if ! grep -q '"sqlite":"ok"' /tmp/digest-health.json; then
  echo "db-integration: sqlite not reported ok in health" >&2
  cat /tmp/digest-health.json >&2
  exit 1
fi

if ! grep -q '"db":"ok"' /tmp/digest-health.json; then
  echo "db-integration: unexpected health body:" >&2
  cat /tmp/digest-health.json >&2
  exit 1
fi

echo "db-integration: health ok"