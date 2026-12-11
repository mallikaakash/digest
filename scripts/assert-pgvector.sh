#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export DATABASE_URL="${DATABASE_URL:-postgresql://digest:digest@localhost:5432/digest}"

pnpm exec tsx ./scripts/assert-pgvector.ts