#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PRD="$ROOT/tasks/prd.json"
command -v jq >/dev/null || { echo "jq required" >&2; exit 1; }
[[ -f "$PRD" ]] || exit 1

jq -r '
  [.userStories[] | select(.passes == false)] as $open |
  ($open | map(.id)) as $ids |
  $open
  | map(. + {
      blocked: (
        (.dependsOn // []) | map(. as $d | $ids | index($d)) | any(. != null)
      )
    })
  | map(select(.blocked == false))
  | sort_by(.priority)
  | .[0].id // empty
' "$PRD"