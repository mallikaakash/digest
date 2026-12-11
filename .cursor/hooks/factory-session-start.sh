#!/bin/bash
# Initialize factory progress log on agent session start.
set -e

INPUT=$(cat)
COMPOSER_MODE=$(echo "$INPUT" | jq -r '.composer_mode // "agent"')
PROGRESS="factory/progress.txt"
PRD_FILE="tasks/prd.json"

if [[ "$COMPOSER_MODE" != "agent" ]]; then
  echo '{}'
  exit 0
fi

if [[ ! -f "$PROGRESS" ]] || [[ ! -s "$PROGRESS" ]]; then
  {
    echo "# Factory progress"
    echo "Started: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
    echo "---"
  } > "$PROGRESS"
fi

if [[ -f "$PRD_FILE" ]]; then
  STORY_ID=$(jq -r '[.userStories[] | select(.passes == false)] | sort_by(.priority) | .[0].id // "none"' "$PRD_FILE" 2>/dev/null || echo "none")
  SESSION_ID=$(echo "$INPUT" | jq -r '.session_id // "unknown"')
  LOG_DIR=".cursor/logs/sessions/$SESSION_ID"
  mkdir -p "$LOG_DIR"
  echo "$STORY_ID" > "$LOG_DIR/story_id.txt"
fi

echo '{}'