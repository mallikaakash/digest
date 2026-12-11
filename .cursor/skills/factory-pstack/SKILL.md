---
name: factory-pstack
description: >-
  Execute digest factory stories through Poteto pstack (/poteto-mode playbooks).
  Use with factory-run for each prd.json story, or factory-long-horizon for
  multi-story autonomous runs with /loop. Requires pstack Cursor plugin installed.
---

# Factory × pstack (Poteto)

Long-horizon execution uses **pstack** rigor (playbooks, verifiable units, checkpoints), not ad-hoc agent improvisation.

## Prerequisites (human, once per machine)

1. Cursor chat: `/add-plugin pstack`
2. `/setup-pstack` — pick models; then **start a new chat**
3. Recommended: `/add-plugin cursor-team-kit` (`deslop`, `control-ui`, `control-cli`)
4. Run `./scripts/ensure-pstack.sh` — should report OK

Check `factory/pstack.json` — set `"enabled": false` only to fall back to plain `factory-run` without playbooks.

## How to attach poteto-mode

For runs longer than one turn:

- Type `/`, choose **`/poteto-mode`**, press **Option+Enter** (Mac) or **Alt+Enter** (Windows) so it stays a **Custom Mode** for the whole session.

Single-turn: plain Enter on one message still works but the skill may fade after a few turns.

## Per-story execution (default factory loop)

Used by **factory-run** when `factory/pstack.json` has `"enabled": true`.

1. `./scripts/pick-next-story.sh` → story id
2. Build prompt: `./scripts/factory-poteto-prompt.sh US-XXX`
3. Send that text as the user message **while `/poteto-mode` is active** (Custom Mode recommended).

The prompt tells poteto-mode which playbook to use (`feature`, `bug-fix`, etc.) and embeds acceptance criteria from `tasks/prd.json`.

4. Poteto playbook runs (delegate, verify on real surface, sequence-verifiable-units).
5. **Digest gate still applies:** `./scripts/verify.sh` must exit 0 before `./scripts/mark-story-complete.sh US-XXX`.
6. Append a row to `factory/decisions.tsv` (timestamp, story_id, event, summary, predicate_delta).

## Long-horizon (many stories, one mission)

Skill **factory-long-horizon** — uses playbook **`autonomous-run`** from `factory/pstack.json`.

Exit predicate (checkable):

```text
Every userStories[].passes is true in tasks/prd.json AND ./scripts/verify.sh exits 0
```

Wake mechanism:

```text
/loop 45m <paste factory/LONG_HORIZON_PROMPT.md body>
```

with `/poteto-mode` in Custom Mode. Autonomous-run step 2 explicitly pairs with Cursor `/loop`.

## Playbook selection

Per story fields in `tasks/prd.json` (optional):

- `kind`: `feature` | `refactor` | `bug` | `perf` | `prototype` | `investigation`
- `playbook`: override playbook name (must match poteto-mode playbooks)

Otherwise use `storyPlaybookDefault` from `factory/pstack.json`.

## Integration rules

- **Phase 0** (`factory/PHASE` = `architect`): do not run pstack implementation playbooks.
- One **completed** story = `passes: true` + verify green + git commit — even if poteto used multiple internal commits.
- Irreversible actions (force-push to shared branches, prod deploy): pause for human per poteto-mode.
- Read `factory/guardrails.md` every run.

## Without the plugin

If `ensure-pstack.sh` fails, stop and tell the user to install pstack. Do not pretend playbooks are loaded.