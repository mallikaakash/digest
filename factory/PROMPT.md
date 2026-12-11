# Factory loop prompt

Paste into Agent chat or use with `/loop 45m` (adjust interval).

---

You are running **one** factory iteration for the digest repo.

**pstack:** Enable `/poteto-mode` (Custom Mode: Option+Enter). Run `./scripts/ensure-pstack.sh` first.

1. Read **factory-run** and **factory-pstack** skills.
2. Read `tasks/prd.json`, `factory/guardrails.md`, `factory/progress.txt`, `AGENTS.md`.
3. If `factory/PHASE` is `architect`, stop and tell the user to run **phase-0-prd** first.
4. `./scripts/factory-poteto-prompt.sh` — run that output under `/poteto-mode` (or plain implement if pstack disabled).
5. Run `./scripts/verify.sh` — must exit 0.
6. Commit, run `./scripts/mark-story-complete.sh <id>`, update `factory/progress.txt`.
7. Stop after one story (the stop hook may continue the session).

Do not implement multiple stories in one run.