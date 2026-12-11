#!/usr/bin/env bash
# Emit a /poteto-mode user prompt for one prd.json story.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PRD="$ROOT/tasks/prd.json"
CFG="$ROOT/factory/pstack.json"
ID="${1:-}"

command -v jq >/dev/null || { echo "jq required" >&2; exit 1; }
[[ -f "$PRD" ]] || { echo "missing $PRD" >&2; exit 1; }

if [[ -z "$ID" ]]; then
  ID="$("$ROOT/scripts/pick-next-story.sh")"
fi
[[ -n "$ID" ]] || { echo "no eligible story" >&2; exit 1; }

DEFAULT_PB="feature"
if [[ -f "$CFG" ]]; then
  DEFAULT_PB="$(jq -r '.storyPlaybookDefault // "feature"' "$CFG")"
fi

STORY="$(jq -c --arg id "$ID" '.userStories[] | select(.id == $id)' "$PRD")"
[[ -n "$STORY" ]] || { echo "story not found: $ID" >&2; exit 1; }

TITLE="$(echo "$STORY" | jq -r '.title')"
DESC="$(echo "$STORY" | jq -r '.description // ""')"
KIND="$(echo "$STORY" | jq -r '.kind // empty')"
PB="$(echo "$STORY" | jq -r '.playbook // empty')"
if [[ -z "$PB" ]] && [[ -n "$KIND" ]] && [[ -f "$CFG" ]]; then
  PB="$(jq -r --arg k "$KIND" '.playbookByStoryKind[$k] // empty' "$CFG")"
fi
[[ -z "$PB" ]] && PB="$DEFAULT_PB"

CRITERIA="$(echo "$STORY" | jq -r '.acceptanceCriteria[] | "- " + .' | sed 's/"/\\"/g')"

VERIFY="./scripts/verify.sh"

cat <<EOF
/poteto-mode Run playbook **${PB}** for digest factory story **${ID}**: ${TITLE}

${DESC}

**Acceptance criteria (must all be true):**
${CRITERIA}

**Repo constraints:** follow AGENTS.md, docs/ARCHITECTURE.md, docs/DESIGN.md. Frontend: use linked design skills when touching UI.

**Factory gates after implementation:**
1. ${VERIFY} exits 0
2. ./scripts/mark-story-complete.sh ${ID}
3. Append factory/progress.txt and a row to factory/decisions.tsv

Implement only this story. Sequence verifiable units; verify on the real surface when UI or CLI is involved.
EOF