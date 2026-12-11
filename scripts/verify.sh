#!/usr/bin/env bash
# Factory verification gate for digest.
#
# Runs in order (any step failing aborts with non-zero exit):
#   1. TypeScript — `pnpm exec tsc --noEmit` (fails on type errors; see lib/verify/tsc-gate.test.ts)
#   2. Production build — `pnpm build` when present in package.json
#   3. DB integration — Next health against SQLite (scripts/db-integration.sh)
#   4. Unit/integration tests — `pnpm test` (Vitest; SQLite via DIGEST_DATA_DIR)
#   5. Playwright smoke — e2e/*.spec.ts on PLAYWRIGHT_PORT (default 3002 in this script)
#
# Environment:
#   DIGEST_DATA_DIR — SQLite data directory (Vitest uses a temp dir automatically)
#   PLAYWRIGHT_PORT — dev server port for e2e (default 3002)
#   VERIFY_SKIP_PLAYWRIGHT=1 — skip step 5 (steps 1–4 still run)
#
# Prerequisites: pnpm only (no Docker).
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

"$ROOT/scripts/db-integration.sh"
echo "verify: db integration ok"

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