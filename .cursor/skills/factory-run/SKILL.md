---
name: factory-run
description: >-
  Execute one user story from tasks/prd.json with verify, commit, and progress
  logging. Use for Ralph-style loops, /loop factory prompts, or when the user says
  run the factory, next story, or continue prd.json.
---

# Factory run (single story)

One run = **exactly one** incomplete story from `tasks/prd.json`.

## Startup (every run)

1. Read `tasks/prd.json`, `factory/guardrails.md`, `factory/progress.txt`, `AGENTS.md`, `docs/ARCHITECTURE.md`.
2. Pick story: lowest `priority` where `passes` is false and all `dependsOn` are complete. If none, report **FACTORY COMPLETE**.
3. Checkout or create branch from `branchName` in prd.json if set.

## Implement

### pstack (default when `factory/pstack.json` → `enabled`)

1. Read **factory-pstack** skill.
2. `./scripts/ensure-pstack.sh` — if it fails, instruct user to run `./scripts/setup-pstack.sh` and stop.
3. Run `./scripts/factory-poteto-prompt.sh <story-id>` and execute that prompt with **`/poteto-mode`** active (Custom Mode for multi-step work).
4. Poteto playbooks own implementation rigor; digest still owns `verify.sh` + `mark-story-complete`.

### Fallback (`enabled: false` or user override)

- Implement only what the story requires; no drive-by refactors.
- Compose UI from `docs/DESIGN.md` + frontend skills (`design-taste-frontend`, `ui-ux-pro-max`, `anti-slop-design`).
- Respect `AGENTS.md` stack locks.

## Verify (mandatory)

```bash
./scripts/verify.sh
```

If verify fails, fix or revert partial work; do not mark story complete.

## Finish

1. Commit with message referencing story id: `US-003: add projects API`
2. `./scripts/mark-story-complete.sh US-XXX`
3. Append to `factory/progress.txt`: date, id, commit sha, notes
4. Record pitfalls in `factory/guardrails.md` if the same mistake could recur

## Stop hook

Cursor `stop` hook may auto-send "continue factory" (max 5 per session). Say **continue factory** manually if needed.

## Do not

- Work multiple stories in one run
- Set `passes: true` without green `verify.sh`
- Change architecture without updating `docs/ARCHITECTURE.md` and user approval