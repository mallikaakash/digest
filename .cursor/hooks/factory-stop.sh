#!/bin/bash
# Auto-continue factory while tasks/prd.json has incomplete stories.
set -e

INPUT=$(cat)
PRD_FILE="tasks/prd.json"
MAX_LOOPS=5
PHASE_FILE="factory/PHASE"

LOOP_COUNT=$(echo "$INPUT" | jq -r '.loop_count // 0')

if [[ -f "$PHASE_FILE" ]] && [[ "$(tr -d '[:space:]' < "$PHASE_FILE")" == "architect" ]]; then
  echo '{}'
  exit 0
fi

if [[ ! -f "$PRD_FILE" ]]; then
  echo '{}'
  exit 0
fi

INCOMPLETE_COUNT=$(jq '[.userStories[] | select(.passes == false)] | length' "$PRD_FILE")

if [[ "$INCOMPLETE_COUNT" -eq 0 ]]; then
  echo '{}'
  exit 0
fi

if [[ "$LOOP_COUNT" -ge "$MAX_LOOPS" ]]; then
  echo '{}'
  exit 0
fi

STATUS=$(echo "$INPUT" | jq -r '.status // "completed"')
if [[ "$STATUS" == "error" ]] || [[ "$STATUS" == "aborted" ]]; then
  echo '{}'
  exit 0
fi

NEXT=$(./scripts/pick-next-story.sh 2>/dev/null || true)
MSG="Continue factory-run: implement the next story in tasks/prd.json (one story only, verify, commit)."
if [[ -n "$NEXT" ]]; then
  MSG="Continue factory-run: implement ${NEXT} only. Run scripts/verify.sh, commit, mark-story-complete."
fi

jq -n --arg m "$MSG" '{followup_message: $m}'