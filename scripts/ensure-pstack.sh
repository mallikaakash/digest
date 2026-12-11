#!/usr/bin/env bash
# Heuristic: pstack plugin leaves a model rule after /setup-pstack.
set -euo pipefail

ok=0
if [[ -f "$HOME/.cursor/rules/pstack-models.mdc" ]]; then
  ok=1
fi
# Project-local rule (some setups)
if [[ -f ".cursor/rules/pstack-models.mdc" ]]; then
  ok=1
fi

if [[ "$ok" -eq 1 ]]; then
  echo "pstack: OK (pstack-models.mdc found)"
  exit 0
fi

echo "pstack: NOT CONFIGURED" >&2
echo "  1. In Cursor chat: /add-plugin pstack" >&2
echo "  2. /setup-pstack" >&2
echo "  3. Start a new chat; use /poteto-mode (Option+Enter for Custom Mode)" >&2
exit 1