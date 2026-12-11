#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PRD="$ROOT/tasks/prd.json"
ID="${1:?usage: mark-story-complete.sh US-XXX}"

command -v jq >/dev/null || { echo "jq required" >&2; exit 1; }
[[ -f "$PRD" ]] || { echo "missing $PRD" >&2; exit 1; }

"$ROOT/scripts/verify.sh"

if ! jq -e --arg id "$ID" '.userStories[] | select(.id == $id)' "$PRD" >/dev/null; then
  echo "story not found: $ID" >&2
  exit 1
fi

tmp="$(mktemp)"
jq --arg id "$ID" '
  .userStories |= map(if .id == $id then .passes = true else . end)
' "$PRD" > "$tmp"
mv "$tmp" "$PRD"
echo "marked complete: $ID"