# Long-horizon factory (paste after /loop with /poteto-mode Custom Mode on)

/poteto-mode Run **autonomous-run** for the digest software factory.

**Exit predicate (non-negotiable):** every entry in `tasks/prd.json` `userStories` has `passes: true`, and `./scripts/verify.sh` exits 0.

**Scope:** implement stories in priority order; respect `dependsOn`; follow `AGENTS.md`, `docs/ARCHITECTURE.md`, and `docs/DESIGN.md`.

**Per story:** use playbook from `factory/pstack.json` / story `kind` (default `feature`). After each story: verify, `./scripts/mark-story-complete.sh <id>`, append `factory/progress.txt` and `factory/decisions.tsv`.

**Rules:** sequence-verifiable-units; no AskQuestion on reversible choices; checkpoint every iteration; commit atomic units; read `factory/guardrails.md`.

When the predicate is met, reply FACTORY COMPLETE with evidence (jq on prd.json + verify output).