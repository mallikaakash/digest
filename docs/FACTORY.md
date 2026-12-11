# Software factory (digest)

Two phases: **architect** (human-in-the-loop) then **execute** (minimal-interaction loop).

## Phase indicator

`factory/PHASE` is one of:

- `architect` — PRD and architecture only; no feature implementation
- `execute` — factory may implement `tasks/prd.json` stories

## Phase 0 — Detailed PRD (how we do it)

1. **Switch to Plan mode** (recommended) or Agent with explicit "Phase 0 only".
2. Invoke skill **`phase-0-prd`**: structured interview → `docs/PRD.md`, `docs/ARCHITECTURE.md`, `AGENTS.md`.
3. You **approve** MVP scope and non-goals in chat.
4. Invoke **`prd-to-stories`**: generates `tasks/prd.json` with machine-checkable acceptance criteria.
5. Set `factory/PHASE` to `execute`.

Optional heavier spec pipelines (install separately):

- **[GitHub Spec Kit](https://github.github.io/spec-kit/)** — `/speckit-specify`, plan, tasks, implement in `.specify/`
- **[auto-spec](https://github.com/MahmoudElderby/auto-spec)** — automates Spec Kit phases in Cursor

Digest defaults to the lighter **PRD.md + prd.json** path so the Ralph hooks stay simple.

## Phase 1 — Execute loop (pstack / Poteto)

**Install once:** `./scripts/setup-pstack.sh` → run `/add-plugin pstack` and `/setup-pstack` in Cursor chat.

| Mechanism | Use |
|-----------|-----|
| **`/poteto-mode`** (Custom Mode) | Playbooks for rigorous implementation |
| **factory-pstack** skill | Wires each `prd.json` story → poteto playbook |
| **factory-run** skill | One story per run; calls pstack when `factory/pstack.json` enabled |
| **factory-long-horizon** + **`factory/LONG_HORIZON_PROMPT.md`** | Many stories via `autonomous-run` + `/loop 45m` |
| **`scripts/factory-poteto-prompt.sh US-XXX`** | Generates the `/poteto-mode` task text |
| **Stop hook** | Continues with pstack-aware follow-up (max 5 per session) |
| **`factory/decisions.tsv`** | Checkpoint log (poteto show-me-your-work alignment) |
| **`scripts/verify.sh`** | Digest gate — must exit 0 before `mark-story-complete` |

### Start a run

```text
Run factory-run: implement the next incomplete story in tasks/prd.json
```

Or:

```text
/loop 45m Run factory-run for digest — one story only, then verify and commit
```

### External full loops (optional)

- [agrimsingh/ralph-wiggum-cursor](https://github.com/agrimsingh/ralph-wiggum-cursor) — `RALPH_TASK.md` + context rotation
- [marcopesani/cursor-ralph](https://github.com/marcopesani/cursor-ralph) — `prd.json` + hooks (this repo adapts the same hook pattern)

## Vocabulary

Use skill **`software-factory`** (Matt Pocock) when whiteboarding triggers, runners, and ticket trackers.