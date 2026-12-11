# digest

**Self-hosted, single-tenant** paper study tool: import arXiv or PDFs, ingest locally, and study with cited chat, goals, quizzes, multi-paper compare, and library search. **No billing**, no accounts, no payment flows — one operator per instance (optional `INSTANCE_SECRET` for write APIs).

Workspace also hosts the spec-driven factory (PRD → architecture → stories → verify).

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

## Self-host quickstart

**Prerequisites:** Node.js 20+, [pnpm](https://pnpm.io).

```bash
pnpm install
cp .env.example .env   # sets DIGEST_DATA_DIR=./data by default
pnpm dev
```

- App: [http://localhost:3000](http://localhost:3000) (`/` landing, `/library`, `/settings`)
- Health: `curl -s http://localhost:3000/api/v1/health` (expect `"sqlite":"ok"`)

SQLite and PDFs live under **`DIGEST_DATA_DIR`** (default **`./data`**); the directory and database are created on first access.

### Environment variables

| Variable | Purpose |
|----------|---------|
| `DIGEST_DATA_DIR` | Local data directory for SQLite DB and stored PDFs (default `./data`) |
| `OPENAI_API_KEY` | BYOK for embeddings and chat (optional when using Ollama + settings) |
| `OPENAI_CHAT_MODEL` | Default chat model name |
| `OLLAMA_BASE_URL` | Local Ollama base URL (default `http://127.0.0.1:11434`) |
| `EMBEDDING_PROVIDER` | Set to `deterministic` for automated tests without API calls |
| `INSTANCE_SECRET` | When set, mutating routes require `Authorization: Bearer <secret>` |

Configure chat and embedding models in the UI at `/settings` or `PATCH /api/v1/settings`. API keys are read from the environment, not stored in the database.

### arXiv and PDFs

Import via `POST /api/v1/papers` with an `arxivId` or PDF upload. PDFs are downloaded **only when you request a paper** (no bulk crawl). Respect [arXiv terms of use](https://info.arxiv.org/help/api/index.html) and paper licenses; use uploads for anything you are not permitted to fetch automatically.

## MVP demo script

Use `BASE=http://localhost:3000`. For automated tests only, run `./scripts/verify.sh` with `EMBEDDING_PROVIDER=deterministic` (no live LLM required).

1. **Stack:** `pnpm dev` → open `$BASE/` and `curl -s $BASE/api/v1/health` (SQLite + vector ok). On a clean tree, `./scripts/verify.sh` exits 0 without Docker.
2. **LLM setup:** Open `/settings` → choose Ollama or OpenAI-compatible, set chat + embedding models → **Test connection** (chat and embedding probes both pass).
3. **Import & ingest:** `POST /api/v1/papers` with `{"arxivId":"1706.03762"}` → `POST /api/v1/papers/:id/ingest` until `ingestStatus` is `ready`.
4. **Cited chat:** Open `/papers/:id` or `POST /api/v1/papers/:id/chat` with `{"message":"What problem does self-attention solve?"}` — expect ≥1 verifiable citation.
5. **Goals & quiz:** `POST /api/v1/papers/:id/goals/generate` → `PATCH /api/v1/goals/:goalId` with `{"completed":true}` for two goals; `POST /api/v1/papers/:id/quiz/generate` → `POST /api/v1/quizzes/:quizId/submit` — response includes `score`.
6. **Multi-paper:** Import a second paper → `POST /api/v1/chat/sessions` with `{"paperIds":["<id1>","<id2>"]}` → `POST /api/v1/chat/sessions/:sessionId/messages` — citations show distinct `paperId`.
7. **Search:** `GET /api/v1/search?q=<phrase from paper 1>` → open `/papers/<paperId>` from results.
8. **No SaaS theater:** Browse `$BASE/` and `$BASE/library` — no login, pricing, or payment UI (single-tenant, no billing).

Same flow is summarized in [docs/PRD.md](docs/PRD.md#mvp-acceptance-demo-script).

## Verification

Run the full factory gate before merging or marking a story complete:

```bash
./scripts/verify.sh
```

`./scripts/verify.sh` runs, in order:

1. `pnpm exec tsc --noEmit` — fails immediately on TypeScript errors (regression covered by `lib/verify/tsc-gate.test.ts`)
2. `pnpm build`
3. SQLite health smoke via production Next (`scripts/db-integration.sh`)
4. `pnpm test` (Vitest against SQLite)
5. Playwright e2e on port `3002` (set `VERIFY_SKIP_PLAYWRIGHT=1` to skip UI smoke only)

Requires **pnpm** only.

## Commits

- The agent should commit small, frequent checkpoints (see `.cursor/rules/git-commit-rhythm.mdc`).
- Optional local timer: `while sleep 1800; do ./scripts/auto-commit.sh; done` (every 30 minutes).