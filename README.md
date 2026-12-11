# digest

Workspace for spec-driven builds (PRD → architecture → design → verify loop).

## Software factory

| Step | What |
|------|------|
| 1 | **Phase 0 PRD** — skill `phase-0-prd` → `docs/PRD.md`, `docs/ARCHITECTURE.md` |
| 2 | **Stories** — skill `prd-to-stories` → `tasks/prd.json` |
| 3 | **Execute** — skill `factory-run` or paste `factory/PROMPT.md`; stop hook continues up to 5× |

Full guide: [docs/FACTORY.md](docs/FACTORY.md). Ecosystem survey: [docs/ECOSYSTEM.md](docs/ECOSYSTEM.md).

Current phase: read `factory/PHASE` (`architect` until PRD is approved).

## Skills

**Project skills** (in repo): `phase-0-prd`, `prd-to-stories`, `factory-run`.

**Linked skills** (personal store): see [.cursor/skills/README.md](.cursor/skills/README.md) — run `./scripts/setup-skills.sh`.

## Commits

- The agent should commit small, frequent checkpoints (see `.cursor/rules/git-commit-rhythm.mdc`).
- Optional local timer: `while sleep 1800; do ./scripts/auto-commit.sh; done` (every 30 minutes).