#!/usr/bin/env bash
# Deterministic factory gate — extend as the stack lands (tsc, test, lint, playwright).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "verify: digest"

if [[ ! -f package.json ]]; then
  echo "verify: no package.json (bootstrap only)" >&2
  exit 1
fi

if ! command -v pnpm >/dev/null 2>&1; then
  echo "verify: pnpm required" >&2
  exit 1
fi

pnpm exec tsc --noEmit
echo "verify: tsc ok"

if grep -q '"build"' package.json; then
  pnpm build
  echo "verify: build ok"
fi

if [[ -f docker-compose.yml ]] && command -v docker >/dev/null 2>&1; then
  docker compose config >/dev/null
  echo "verify: docker compose config ok"
  "$ROOT/scripts/db-integration.sh"
  echo "verify: db integration ok"
  export DATABASE_URL="${DATABASE_URL:-postgresql://digest:digest@localhost:5432/digest}"
  if grep -q '"test"' package.json; then
    pnpm test
    echo "verify: test ok"
  fi
  if [[ -f playwright.config.ts ]]; then
    pnpm exec playwright install chromium
    PLAYWRIGHT_PORT=3002 pnpm exec playwright test
    echo "verify: playwright ok"
  fi
fi

echo "verify: all checks passed"