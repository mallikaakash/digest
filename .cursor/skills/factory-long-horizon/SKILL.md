---
name: factory-long-horizon
description: >-
  Run the full tasks/prd.json queue using pstack autonomous-run plus Cursor /loop.
  Use when the user wants long-running minimal-interaction factory execution,
  overnight build, or run until all stories pass.
---

# Factory long horizon (pstack autonomous-run)

## Before starting

- `factory/PHASE` must be `execute`
- `./scripts/ensure-pstack.sh` OK
- `factory/pstack.json` → `"enabled": true`
- User opted in (e.g. "run factory until done", "long horizon", "going to bed")

## Setup session

1. Enable **`/poteto-mode`** via Custom Mode (Option+Enter).
2. Start loop:

```text
/loop 45m
```

3. Paste contents of `factory/LONG_HORIZON_PROMPT.md`.

## Predicate (do not relax)

All of:

- `jq '[.userStories[].passes] | all'` is true on `tasks/prd.json`
- `./scripts/verify.sh` exits 0

## Each loop iteration

Follow **factory-pstack** + poteto **autonomous-run** playbook:

- Smallest justified change → verify → commit if advanced
- **sequence-verifiable-units** between checks
- Row in `factory/decisions.tsv` per iteration
- Complete at most **one** new `passes: true` per iteration unless verify batching is explicit in the story

## Stop conditions

- Predicate met → report FACTORY COMPLETE
- Genuine dead end → surface to human (do not fake completion)
- Cursor stop hook may continue up to 5 auto follow-ups; `/loop` handles longer horizons

## Reply format

Exit condition, iterations, stories completed, commits, final predicate state.