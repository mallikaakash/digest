# Software factory ecosystem (research notes)

Curated from public skills and playbooks relevant to digest. Not an endorsement — pick what fits your risk tolerance.

## Matt Pocock — `software-factory`

- **Repo:** [mattpocock/skills](https://github.com/mattpocock/skills) (`software-factory` skill)
- **Install:** `npx skills add mattpocock/skills --skill software-factory`
- **Purpose:** Shared vocabulary (task, run, trigger, runner, ticket tracker, git host, orchestrator). `disable-model-invocation: true` — use when *designing* a factory, not for codegen.
- **Also:** `setup-matt-pocock-skills` for his daily engineering skills via the same repo.
- **Installed:** personal Agent Store as `software-factory/`

## Poteto / Cursor `pstack` — high-autonomy shipping

- **Source:** [cursor/plugins — pstack/poteto-mode](https://github.com/cursor/plugins/tree/main/pstack/skills/poteto-mode)
- **Entry:** `/poteto-mode` routes goals to **22 playbooks** (autopilot-full, hillclimb, autonomous-run, orchestrate, etc.)
- **Philosophy:** Assume VM dies; atomic pushes; **verifier swarms** (different model family); merge only after live checks — not green CI alone. Operator gates for irreversible actions.
- **Related bundle:** [tcxcx/bald-potato-software-factory](https://github.com/tcxcx/bald-potato-software-factory) packages pstack playbooks + many skills for multiple ADEs.
- **Digest stance:** Lighter local loop first; adopt poteto playbooks when you want overnight parallel PR fleets with `decisions.tsv` audit trails.

## Ralph-style Cursor loops

| Project | State file | Notes |
|---------|------------|-------|
| [agrimsingh/ralph-wiggum-cursor](https://github.com/agrimsingh/ralph-wiggum-cursor) | `RALPH_TASK.md` checkboxes | Context rotation ~80k tokens; `.ralph/progress.md` |
| [marcopesani/cursor-ralph](https://github.com/marcopesani/cursor-ralph) | `prd.json` | Stop hook auto-continue |
| [peppescaffidi/cursor-ralph-loop](https://github.com/peppescaffidi/cursor-ralph-loop) | `tasks/prd.json` | PRD skill → JSON; one US per run |
| [bgoldmann/ralph](https://github.com/bgoldmann/ralph) | prd + scripts | `/ralph-workflow` skill |
| [dososo/agent-loop-skill](https://github.com/dososo/agent-loop-skill) | Planner / Generator / Evaluator | Cross-agent |
| [uditgoenka/autoresearch](https://github.com/uditgoenka/autoresearch) | Git verify keep/revert | Mechanical gates |

**Digest** uses `tasks/prd.json` + hooks patterned after marcopesani/cursor-ralph.

## Spec-driven PRD (alternative to phase-0-prd)

| Tool | Flow |
|------|------|
| [GitHub Spec Kit](https://github.github.io/spec-kit/) | constitution → specify → clarify → plan → tasks → implement |
| [auto-spec](https://github.com/MahmoudElderby/auto-spec) | Full pipeline automation on top of Spec Kit |
| [VoltAgent awesome-claude-design](https://github.com/VoltAgent/awesome-claude-design) | `DESIGN.md` templates |

## Frontend skills (already linked)

See `.cursor/skills/README.md` — taste-skill, ui-ux-pro-max, web-design-engineer, anti-slop-design.

## When to use what

| Goal | Start here |
|------|------------|
| First SaaS MVP in digest | `phase-0-prd` → `prd-to-stories` → `factory-run` |
| Name factory components for a team doc | `software-factory` (Pocock) |
| Overnight merged PR queue | Poteto `autopilot-full` (Cursor plugin) |
| Formal enterprise spec traceability | Spec Kit + optional auto-spec |