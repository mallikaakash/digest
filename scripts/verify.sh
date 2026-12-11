#!/usr/bin/env bash
# Factory verification gate for digest.
#
# Runs in order (any step failing aborts with non-zero exit):
#   1. TypeScript — `pnpm exec tsc --noEmit` (fails on type errors; see lib/verify/tsc-gate.test.ts)
#   2. Production build — `pnpm build` when present in package.json
#   3. Docker Compose config — when docker-compose.yml exists and Docker daemon is reachable
#   4. DB integration — migrate, pgvector assert, Next health (scripts/db-integration.sh)
#   5. Unit/integration tests — `pnpm test` (Vitest; needs Postgres)
#   6. Playwright smoke — e2e/*.spec.ts on PLAYWRIGHT_PORT (default 3002 in this script)
#
# Environment:
#   DATABASE_URL — Postgres connection (default postgresql://digest:digest@localhost:5432/digest)
#   PLAYWRIGHT_PORT — dev server port for e2e (default 3002)
#   VERIFY_SKIP_PLAYWRIGHT=1 — skip step 6 (steps 1–5 still run)
#
# Prerequisites: pnpm, Docker Desktop (or engine) running for steps 3–6.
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

if [[ ! -f docker-compose.yml ]]; then
  echo "verify: all checks passed"
  exit 0
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "verify: docker CLI required for integration tests (install Docker)" >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  echo "verify: Docker daemon not running — start Docker Desktop, then re-run ./scripts/verify.sh" >&2
  exit 1
fi

docker compose config >/dev/null
echo "verify: docker compose config ok"

"$ROOT/scripts/db-integration.sh"
echo "verify: db integration ok"

export DATABASE_URL="${DATABASE_URL:-postgresql://digest:digest@localhost:5432/digest}"

if grep -q '"test"' package.json; then
  pnpm test
  echo "verify: test ok"
fi

if [[ -f playwright.config.ts ]] && [[ "${VERIFY_SKIP_PLAYWRIGHT:-}" != "1" ]]; then
  pnpm exec playwright install chromium
  PLAYWRIGHT_PORT="${PLAYWRIGHT_PORT:-3002}" pnpm exec playwright test
  echo "verify: playwright ok"
elif [[ -f playwright.config.ts ]]; then
  echo "verify: playwright skipped (VERIFY_SKIP_PLAYWRIGHT=1)"
fi

echo "verify: all checks passed"