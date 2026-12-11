#!/usr/bin/env bash
# Snapshot uncommitted work on a timer (e.g. cron or: while true; do ./scripts/auto-commit.sh; sleep 1800; done)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! git rev-parse --git-dir >/dev/null 2>&1; then
  echo "auto-commit: not a git repo" >&2
  exit 1
fi

if [[ -z "$(git status --porcelain)" ]]; then
  echo "auto-commit: clean working tree"
  exit 0
fi

if git diff --quiet && git diff --cached --quiet; then
  # Untracked only
  :
fi

# Block likely secrets
if git status --porcelain | grep -qE '\.env$|credentials|\.pem$'; then
  echo "auto-commit: refused — possible secrets in changes" >&2
  exit 2
fi

TS="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
git add -A
git reset -q -- .env .env.* 2>/dev/null || true

if git diff --cached --quiet; then
  echo "auto-commit: nothing safe to stage"
  exit 0
fi

git commit -m "$(cat <<EOF
chore: autosave $TS

Periodic snapshot of work in progress.
EOF
)"

echo "auto-commit: committed $(git rev-parse --short HEAD)"