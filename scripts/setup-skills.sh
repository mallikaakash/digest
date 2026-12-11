#!/usr/bin/env bash
# Link personal Agent Store frontend skills into .cursor/skills/
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STORE="${CURSOR_USER_SKILLS:-$HOME/Library/Application Support/Cursor/AgentStores/cursor_agent_stores/u480891206/files/skills}"
DEST="$ROOT/.cursor/skills"

mkdir -p "$DEST"
for name in design-taste-frontend ui-ux-pro-max web-design-engineer anti-slop-design software-factory; do
  src="$STORE/$name"
  if [[ ! -d "$src" ]]; then
    echo "missing skill: $src (install upstream repos into your Agent Store first)" >&2
    continue
  fi
  ln -sfn "$src" "$DEST/$name"
  echo "linked $name"
done