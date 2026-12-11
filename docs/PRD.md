# PRD: digest

**Status:** approved  
**Last updated:** 2025-12-11 (rev. local-first stack)  
**Owner:** Aakash  

## Revision (2025-12-11)

**Direction:** Treat digest as a **local assistant** on the laptop—not a Docker database appliance.

| Was (MVP v1 shipped) | Now (approved target) |
|----------------------|------------------------|
| PostgreSQL 16 + pgvector in Docker | **SQLite** file(s) under a local data directory |
| Drizzle + Postgres migrations | **SQL migrations** on SQLite (implementation may use Drizzle SQLite or a thin repo layer) |
| `docker compose up` + `DATABASE_URL` | **`pnpm dev`** only; `DIGEST_DATA_DIR` (default `./data`) |
| Embeddings mostly OpenAI / deterministic | **Ollama embeddings first-class**; OpenAI-compatible optional (BYOK) |
| LLM split across `.env` + `/settings` | **One guided setup** at `/settings` (detect Ollama, test chat + embeddings) |

**UI, API shapes (`/api/v1/*`), and citation contract are unchanged.** Postgres/Docker code may remain until migration stories land; new work follows this PRD.

## Overview

### Problem

ML and CS readers cannot keep up with arXiv-scale output. Long PDFs, missing context, and no one to ask force a choice between giving up quickly or spending hours on prerequisites. Hosted tools like [Paper Breakdown](https://paperbreakdown.com/landing-page) show demand for grounded AI study, but couple that value to proprietary corpora, models, and subscriptions.

### Primary user

**Primary:** Individual researcher or advanced student running digest **on localhost** as a personal study assistant—no containers, no managed DB.

**Secondary (later):** Same binary copied to a home server (still single-tenant; optional `INSTANCE_SECRET`).

### Solution (one line)

**Local digest:** add papers from arXiv or PDF, read with a cited AI tutor, goals, quizzes, multi-paper chat, and search over *your* library—**Ollama or BYOK**, all state in a **local data folder**, no billing.

## Goals

- Ship a credible **local-first** Paper Breakdown–class experience without accounts or payments.
- Every assistant answer in scope links to **verifiable citations** (chunk + quote + page/section).
- **One-step LLM setup** for the common case: Ollama running locally (chat + embeddings) with test connection in UI.
- Support **OpenAI-compatible APIs** (BYOK) as an alternative in the same settings flow.
- **No Docker** in the documented or verify path; app starts with `pnpm install && pnpm dev`.
- Document arXiv/PDF **license and terms** respect in README and UI copy.
- Week-1 success: one user completes the [demo script](#mvp-acceptance-demo-script) on `localhost` without cloud accounts when using Ollama only.

## Non-goals (v1)

- **Billing**, subscriptions, usage metering, or “Pro tiers.”
- **Multi-tenant SaaS** or org/team RBAC beyond optional instance secret.
- **User accounts** (email, OAuth, SSO).
- **70k+ arXiv index**, daily recommendation feed, or agentic search across a global corpus.
- **Curated learning tracks** product (marketplace/catalog).
- **Interactive explainer widgets** generated inside chat (sliders/steppers).
- **Multimodal** PDF crop → vision prompts.
- **CLI / MCP** package (tracked in backlog).
- **Default outbound telemetry** (opt-in only if ever added).
- **PostgreSQL / Docker** as required runtime (legacy removal in migration stories).

## User roles

| Role | Description |
|------|-------------|
| **Reader** | Single operator of the instance; adds papers, chats, completes goals/quizzes. |
| **Instance** | Not a human—optional `INSTANCE_SECRET` gates write/API when set. |

## Permissions (high level)

| Action | Reader (local) | With `INSTANCE_SECRET` set |
|--------|----------------|----------------------------|
| View library & read PDFs | Yes | Yes (with secret header/cookie) |
| Add / remove papers | Yes | Yes (authenticated) |
| Chat, goals, quiz, search | Yes | Yes (authenticated) |
| Change LLM settings | Yes | Yes (authenticated) |
| Manage other users | N/A | N/A |

## Core workflows

### 1. Start local app

- **Actor:** Reader  
- **Preconditions:** Node 20+, pnpm  
- **Steps:** Clone repo → `pnpm install` → optional copy `.env.example` → `pnpm dev` → open app URL → complete **LLM setup** if prompted  
- **Outcome:** Health check passes; data directory created; empty library loads  

### 2. Configure AI (first run)

- **Actor:** Reader  
- **Preconditions:** App running  
- **Steps:** Open `/settings` → choose **Ollama** (default if reachable) or **OpenAI-compatible** → pick chat + embedding models → **Test** → Save  
- **Outcome:** Chat, goals, quiz, ingest embeddings all use the configured provider; secrets for BYOK live in env or local data config (never committed)  

### 3. Add a paper (arXiv)

- **Actor:** Reader  
- **Preconditions:** Valid arXiv ID; network for metadata/PDF fetch  
- **Steps:** Enter ID → system fetches metadata and PDF → ingest chunks + embeddings  
- **Outcome:** Paper appears in library with status `ready`  

### 4. Add a paper (PDF upload)

- **Actor:** Reader  
- **Preconditions:** PDF file ≤ configured size limit  
- **Steps:** Upload → title/metadata prompt if missing → ingest  
- **Outcome:** Paper stored on disk under data dir; searchable like arXiv papers  

### 5. Study with cited chat (single paper)

- **Actor:** Reader  
- **Preconditions:** Paper `ready`; LLM configured  
- **Steps:** Open paper → ask questions in side panel → click citation → viewer scrolls/highlights source  
- **Outcome:** Messages include `citations[]` referencing stored chunks  

### 6. Study goals

- **Actor:** Reader  
- **Preconditions:** Paper `ready`; LLM configured  
- **Steps:** Generate goals → track checkboxes → optionally ask follow-up in chat  
- **Outcome:** Persisted goal list per paper with completion state  

### 7. Quiz

- **Actor:** Reader  
- **Preconditions:** Paper `ready`; LLM configured  
- **Steps:** Generate MCQ set → answer → see score + explanations with citations  
- **Outcome:** Stored attempt or session result for review  

### 8. Multi-paper chat (≤3)

- **Actor:** Reader  
- **Preconditions:** ≥2 papers `ready` in library  
- **Steps:** Create session → select up to 3 papers → chat with color-coded citations per paper  
- **Outcome:** Answers attribute claims to the correct `paperId`  

### 9. Search local library

- **Actor:** Reader  
- **Preconditions:** ≥1 paper indexed  
- **Steps:** Query by keyword or semantic embedding over library chunks/metadata  
- **Outcome:** Ranked papers/snippets linking to reader  

## Data entities

- **Paper** — source (arxiv | upload), external ids, title, authors, abstract, file location, ingest status  
- **Chunk** — text span, section, page, embedding vector, `paperId`  
- **ChatThread** — single-paper or multi-paper session  
- **Message** — role, content, citations, `threadId`  
- **StudyGoal** — title, description, completed, `paperId`  
- **Quiz** / **QuizQuestion** / **QuizAttempt** — generated MCQs, choices, user answers, explanations  
- **Settings** — LLM provider, chat + **embedding** model names, base URLs; API keys from env or local secrets file under data dir  

## Integrations

- **arXiv API** — metadata and PDF download (user-triggered per paper).  
- **LLM providers** — **Ollama** (default local path: chat + embeddings); OpenAI-compatible HTTP (BYOK).  
- **No** payment, email, or analytics vendors in v1.  

## MVP acceptance (demo script)

Commands and paths match [README.md](../README.md#mvp-demo-script) (`BASE=http://localhost:3000`). **After migration stories:** step 1 must not require Docker.

1. `pnpm dev` → `GET /` and `GET /api/v1/health` return 200 (health reports local SQLite + vector extension ok); `./scripts/verify.sh` exits 0 without Docker.  
2. Complete LLM setup (Ollama or BYOK) via `/settings` → Test connection passes (chat and embedding probes).  
3. `POST /api/v1/papers` with `{"arxivId":"1706.03762"}` → `POST /api/v1/papers/:id/ingest` until `ingestStatus` is `ready`.  
 4. Open `/papers/:id` → `POST /api/v1/papers/:id/chat` (or reader UI) for “What problem does self-attention solve?” → ≥1 verifiable citation.  
 5. `POST /api/v1/papers/:id/goals/generate` → `PATCH /api/v1/goals/:goalId` (two complete); `POST /api/v1/papers/:id/quiz/generate` → `POST /api/v1/quizzes/:quizId/submit` with score.  
 6. Second paper → `POST /api/v1/chat/sessions` → `POST /api/v1/chat/sessions/:sessionId/messages` with distinct `paperId` in citations.  
 7. `GET /api/v1/search?q=<phrase>` → open correct paper.  
8. `/` and `/library` — no login, pricing, or payment (single-tenant, no billing).  

## Open questions

| Question | Blocking? |
|----------|-----------|
| sqlite-vec vs LanceDB for vectors? | **ARCHITECTURE** — default sqlite-vec in single DB file; LanceDB if chunk scale demands it |
| Store BYOK in `data/secrets.json` vs env-only? | LATER — story US-025 may allow data-dir secrets for one-step UI |
| Max PDF upload size default (e.g. 32MB vs 64MB)? | LATER |
| Persist chat forever vs retention cap? | LATER |
| AGPL vs MIT for repo license? | LATER |