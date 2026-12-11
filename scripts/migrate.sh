#!/usr/bin/env bash
# Apply Drizzle migrations against DATABASE_URL (run after `docker compose up -d db`).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export DATABASE_URL="${DATABASE_URL:-postgresql://digest:digest@localhost:5432/digest}"

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

echo "migrate: applying to ${DATABASE_URL%%@*}@***"
pnpm exec drizzle-kit migrate
echo "migrate: done"