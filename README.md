# digest

Workspace for spec-driven builds (PRD → architecture → design → verify loop).

## Software factory

| Step | What |
|------|------|
| 1 | **Phase 0 PRD** — skill `phase-0-prd` → `docs/PRD.md`, `docs/ARCHITECTURE.md` |
| 2 | **Stories** — skill `prd-to-stories` → `tasks/prd.json` |
| 3 | **Execute** — `/poteto-mode` (Custom Mode) + `factory-run` / `factory-pstack`; long runs: `factory-long-horizon` + `/loop` |

Full guide: [docs/FACTORY.md](docs/FACTORY.md). Ecosystem survey: [docs/ECOSYSTEM.md](docs/ECOSYSTEM.md).

Current phase: read `factory/PHASE` (`execute` — PRD approved 2025-12-11; see `docs/PRD.md`).

## Skills

**Project skills** (in repo): `phase-0-prd`, `prd-to-stories`, `factory-run`, `factory-pstack`, `factory-long-horizon`.

**pstack plugin** (Cursor chat, not git): `/add-plugin pstack` — see `./scripts/setup-pstack.sh`.

**Linked skills** (personal store): see [.cursor/skills/README.md](.cursor/skills/README.md) — run `./scripts/setup-skills.sh`.

## Local database (self-host)

```bash
docker compose up -d db
export DATABASE_URL=postgresql://digest:digest@localhost:5432/digest
./scripts/migrate.sh    # run after first boot or pulling new migrations
curl -s http://localhost:3000/api/v1/health
```

Embeddings: set `OPENAI_API_KEY`, or `EMBEDDING_PROVIDER=deterministic` for local/tests. Chat: configure model and base URL at `/settings` or `PATCH /api/v1/settings`; API keys stay in env (`OPENAI_API_KEY`, optional `OLLAMA_BASE_URL`). After adding a paper, run ingest:

```bash
curl -s -X POST "http://localhost:3000/api/v1/papers/<paper-id>/ingest"
```

After container start (or on deploy), apply migrations before serving traffic. Development: run `./scripts/migrate.sh` once `db` is healthy.

## Verification

Run the full factory gate before merging or marking a story complete:

```bash
docker compose up -d db
./scripts/verify.sh
```

`./scripts/verify.sh` runs, in order:

1. `pnpm exec tsc --noEmit` — fails immediately on TypeScript errors (regression covered by `lib/verify/tsc-gate.test.ts`)
2. `pnpm build`
3. Docker Compose validation, DB migrations, pgvector check, and a short Next.js health smoke (`scripts/db-integration.sh`)
4. `pnpm test` (Vitest against Postgres)
5. Playwright e2e on port `3002` (set `VERIFY_SKIP_PLAYWRIGHT=1` to skip UI smoke only)

Requires **pnpm** and a running **Docker** daemon for integration and e2e steps.

## Commits

- The agent should commit small, frequent checkpoints (see `.cursor/rules/git-commit-rhythm.mdc`).
- Optional local timer: `while sleep 1800; do ./scripts/auto-commit.sh; done` (every 30 minutes).