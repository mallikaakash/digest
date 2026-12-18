# Digest

Read research papers, highlight passages and sketch in the margins. Search your library offline. Connect a model for cited explanations, quizzes and conversations across papers. Digest is open source under [Apache 2.0](LICENSE), self-hosted and single-tenant, with no accounts and no billing.

## Desktop preview

[Download Digest](https://digest-paper-reader.vercel.app/#downloads) and open the installer for your computer. Choose the PKG for your Mac chip, the Windows x64 EXE or the Linux amd64 DEB for Ubuntu 22.04+ and Debian 12+. Apple may block this unnotarized preview and Windows may warn about the unsigned installer.

Launch Digest from the applications menu. The library opens in your default browser on your computer. Import a local PDF with indexing enabled to search selectable text across papers. Reading, annotations and word search work offline. Image-only scans need OCR before indexing. Fetching papers from arXiv needs internet.

The runtime, PDF viewer, SQLite and local search are included. For chat and quizzes, connect a local model or a hosted provider in **Settings**. Model weights are separate. See the [release guide](docs/DISTRIBUTION.md) for storage locations and build instructions.

## Run from source

Install Git, Node.js **22.13+** and pnpm 9.15.4. No Docker, external database, API key or environment file is required.

```bash
git clone https://github.com/mallikaakash/digest.git
cd digest
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Open [Settings](http://localhost:3000/settings) or use the port printed by Next.js. The first database access creates the library and applies migrations. If Corepack is unavailable, install pnpm 9.15.4 first.

### From a PDF to a study session

1. Open **Library → Add paper** and paste an arXiv link or upload a PDF. Leave indexing enabled for local word search. Open the title to start reading.
2. For AI, choose OpenAI, OpenRouter, Anthropic, Ollama, LM Studio or a custom OpenAI-compatible endpoint in **Settings**. Enter a model ID supported by your account or already running locally. Check the base URL before entering a key. **Save and test** makes a small request that your provider may charge for.
3. Keep **Built-in word search** to index offline. A chat provider receives your questions and relevant passages. Optional remote embeddings receive paper text and search queries. Set a separate endpoint, model and key for embeddings if desired. Reindex existing papers after changing the search model.
4. Choose **Index paper** in Library or **Index for AI** in the reader. When ready, search by title, ID or passage, open **Chat**, generate **Goals** or take a **Quiz**. Select two or three ready papers and press **Compare** for a shared chat. Click a citation to jump to the source page.
5. In **Select** mode drag across text, then choose **Explain here** for an indexed page, **Highlight**, **Comment** or **Ask about selection**. Review the question and send it in Chat. Image-only scans need OCR before text selection will work. Use the arrow keys to turn pages. Find text with **Find next** and save a **Bookmark** to the Notes tab. Use **Canvas** for a dotted margin beside each page. Draw with Pen, Box, Oval or Arrow, or click with Note to add text. Choose Move and drag an ink stroke or shape to reposition it. Open **Notes** to revisit, edit or remove annotations. The original PDF stays unchanged.

Back up the entire `DIGEST_DATA_DIR` (default `./data`) with the app stopped. It holds the SQLite library, annotations, settings and PDFs. Keep the app on a trusted machine. The optional instance secret protects writes only. The browser asks for it on the first protected action and remembers it in that tab.

### Environment variables

| Variable | Purpose |
|----------|---------|
| `DIGEST_DATA_DIR` | Local data directory for SQLite DB and stored PDFs (default `./data`) |
| `OPENAI_API_KEY` | BYOK for embeddings and chat (optional when using Ollama + settings) |
| `OPENAI_CHAT_MODEL` | Default chat model name |
| `OLLAMA_BASE_URL` | Local Ollama base URL (default `http://127.0.0.1:11434`) |
| `EMBEDDING_PROVIDER` | Set to `deterministic` for automated tests without API calls |
| `INSTANCE_SECRET` | When set, mutating routes require `Authorization: Bearer <secret>` |

Configure chat and embedding models in the UI at `/settings` or `PATCH /api/v1/settings`. Keys entered in Settings are stored in an unencrypted, endpoint-specific file named `secrets.json` under the data directory. Treat backups as sensitive. For an environment key, copy `.env.example` to `.env` and set `OPENAI_API_KEY` and optionally `OPENAI_BASE_URL`.

### arXiv and PDFs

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