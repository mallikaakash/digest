#!/usr/bin/env bash
echo "Install Poteto pstack (Cursor plugin — run in Agent chat, not terminal):"
echo ""
echo "  /add-plugin pstack"
echo "  /setup-pstack"
echo ""
echo "Optional (deslop + browser/CLI control during verify):"
echo ""
echo "  /add-plugin cursor-team-kit"
echo ""
echo "Then start a NEW chat, run ./scripts/ensure-pstack.sh, and enable Custom Mode:"
echo "  /poteto-mode  +  Option+Enter (Mac) or Alt+Enter (Windows)"
echo ""
if ./scripts/ensure-pstack.sh 2>/dev/null; then
  :
else
  exit 1
fi