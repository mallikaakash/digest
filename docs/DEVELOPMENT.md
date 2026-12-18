# Digest development guide

## Environment variables

| Variable | Purpose |
|----------|---------|
| `DIGEST_DATA_DIR` | Local data directory for SQLite DB and stored PDFs (default `./data`) |
| `OPENAI_API_KEY` | BYOK for embeddings and chat (optional when using Ollama + settings) |
| `OPENAI_CHAT_MODEL` | Default chat model name |
| `OLLAMA_BASE_URL` | Local Ollama base URL (default `http://127.0.0.1:11434`) |
| `EMBEDDING_PROVIDER` | Set to `deterministic` for automated tests without API calls |
| `INSTANCE_SECRET` | When set, mutating routes require `Authorization: Bearer <secret>` |

Configure chat and embedding models in the UI at `/settings` or `PATCH /api/v1/settings`. Keys entered in Settings are stored in an unencrypted, endpoint-specific file named `secrets.json` under the data directory. Treat backups as sensitive. For an environment key, copy `.env.example` to `.env` and set `OPENAI_API_KEY` and optionally `OPENAI_BASE_URL`.

## arXiv and PDFs

Import via `POST /api/v1/papers` with an `arxivId` or PDF upload. PDFs are downloaded **only when you request a paper** (no bulk crawl). Respect [arXiv terms of use](https://info.arxiv.org/help/api/index.html) and paper licenses; use uploads for anything you are not permitted to fetch automatically.

## Developer API smoke test

Use `BASE=http://localhost:3000`. For automated tests only, run `./scripts/verify.sh` with `EMBEDDING_PROVIDER=deterministic` (no live LLM required).

1. **Stack:** `pnpm dev` → open `$BASE/` and `curl -s $BASE/api/v1/health` (SQLite + vector ok). On a clean tree, `./scripts/verify.sh` exits 0 without Docker.
2. **LLM setup:** Open `/settings` → choose Ollama or OpenAI-compatible, set chat + embedding models → **Save and test** (chat and embedding probes both pass).
3. **Import & ingest:** `POST /api/v1/papers` with `{"arxivId":"1706.03762"}` → `POST /api/v1/papers/:id/ingest` until `ingestStatus` is `ready`.
4. **Cited chat:** Open `/papers/:id` or `POST /api/v1/papers/:id/chat` with `{"message":"What problem does self-attention solve?"}` — expect ≥1 verifiable citation.
5. **Goals & quiz:** `POST /api/v1/papers/:id/goals/generate` → `PATCH /api/v1/goals/:goalId` with `{"completed":true}` for two goals; `POST /api/v1/papers/:id/quiz/generate` → `POST /api/v1/quizzes/:quizId/submit` — response includes `score`.
6. **Multi-paper:** Import a second paper → `POST /api/v1/chat/sessions` with `{"paperIds":["<id1>","<id2>"]}` → `POST /api/v1/chat/sessions/:sessionId/messages` — citations show distinct `paperId`.
7. **Search:** `GET /api/v1/search?q=<phrase from paper 1>` → open `/papers/<paperId>` from results.
8. **Local access** Browse `$BASE/` and `$BASE/library` — no login, pricing, or payment UI (single-tenant, no billing).

Same flow is summarized in [docs/PRD.md](PRD.md#mvp-acceptance-demo-script).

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