# digest

Workspace for spec-driven builds (PRD → architecture → design → verify loop).

## Skills

See [.cursor/skills/README.md](.cursor/skills/README.md). Run `./scripts/setup-skills.sh` to wire symlinks.

## Commits

- The agent should commit small, frequent checkpoints (see `.cursor/rules/git-commit-rhythm.mdc`).
- Optional local timer: `chmod +x scripts/auto-commit.sh` then e.g. `while sleep 1800; do ./scripts/auto-commit.sh; done` (every 30 minutes).