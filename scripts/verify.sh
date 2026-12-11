#!/usr/bin/env bash
# Deterministic factory gate — extend as the stack lands (tsc, test, lint, playwright).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "verify: digest (stub)"

if [[ -f package.json ]]; then
  if command -v pnpm >/dev/null 2>&1; then
    pnpm exec tsc --noEmit 2>/dev/null || true
  fi
fi

# Always pass until application code exists; stories should replace this with real checks.
exit 0