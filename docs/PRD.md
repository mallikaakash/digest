# PRD: digest

**Status:** approved  
**Last updated:** 2025-12-11  
**Owner:** Aakash  

## Overview

### Problem

ML and CS readers cannot keep up with arXiv-scale output. Long PDFs, missing context, and no one to ask force a choice between giving up quickly or spending hours on prerequisites. Hosted tools like [Paper Breakdown](https://paperbreakdown.com/landing-page) show demand for grounded AI study, but couple that value to proprietary corpora, models, and subscriptions.

### Primary user

**Primary:** Individual researcher or advanced student running software locally (localhost / self-hosted Docker) who wants to deeply understand papers they choose—not a managed feed at web scale.

**Secondary (later):** Small lab sharing one instance on a LAN (same single-tenant model; no org product in v1).

### Solution (one line)

**Self-hosted digest:** add papers from arXiv or PDF, read with a cited AI tutor, structured study goals, quizzes, multi-paper chat, and search over *your* library—BYOK or local Ollama, no billing.

## Goals

- Ship a credible **local-first** Paper Breakdown–class experience without accounts or payments.
- Every assistant answer in scope links to **verifiable citations** (chunk + quote + page/section).
- Support **OpenAI-compatible APIs** (BYOK) and **optional Ollama** on the same machine.
- **Docker Compose** path: Postgres + pgvector + app in minutes on a laptop or home server.
- Document arXiv/PDF **license and terms** respect in README and UI copy.
- Week-1 success: one user completes the [demo script](#mvp-acceptance-demo-script) on `localhost` without cloud accounts (except optional LLM API key).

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

### 1. Start local stack

- **Actor:** Reader  
- **Preconditions:** Docker (or local Postgres), Node 20+, pnpm  
- **Steps:** Clone repo → `docker compose up` → open app URL → optionally set API keys in env/UI  
- **Outcome:** Health check passes; empty library loads  

### 2. Add a paper (arXiv)

- **Actor:** Reader  
- **Preconditions:** Valid arXiv ID; network for metadata/PDF fetch  
- **Steps:** Enter ID → system fetches metadata and PDF → ingest chunks + embeddings  
- **Outcome:** Paper appears in library with status `ready`  

### 3. Add a paper (PDF upload)

- **Actor:** Reader  
- **Preconditions:** PDF file ≤ configured size limit  
- **Steps:** Upload → title/metadata prompt if missing → ingest  
- **Outcome:** Paper stored on disk/DB path; searchable like arXiv papers  

### 4. Study with cited chat (single paper)

- **Actor:** Reader  
- **Preconditions:** Paper `ready`; LLM configured (BYOK or Ollama)  
- **Steps:** Open paper → ask questions in side panel → click citation → viewer scrolls/highlights source  
- **Outcome:** Messages include `citations[]` referencing stored chunks  

### 5. Study goals

- **Actor:** Reader  
- **Preconditions:** Paper `ready`; LLM configured  
- **Steps:** Generate goals → track checkboxes → optionally ask follow-up in chat  
- **Outcome:** Persisted goal list per paper with completion state  

### 6. Quiz

- **Actor:** Reader  
- **Preconditions:** Paper `ready`; LLM configured  
- **Steps:** Generate MCQ set → answer → see score + explanations with citations  
- **Outcome:** Stored attempt or session result for review  

### 7. Multi-paper chat (≤3)

- **Actor:** Reader  
- **Preconditions:** ≥2 papers `ready` in library  
- **Steps:** Create session → select up to 3 papers → chat with color-coded citations per paper  
- **Outcome:** Answers attribute claims to the correct `paperId`  

### 8. Search local library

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
- **Settings** — LLM provider URL, model names, encrypted or env-backed API keys (instance-level)  

## Integrations

- **arXiv API** — metadata and PDF download (user-triggered per paper).  
- **LLM providers** — OpenAI-compatible HTTP; **Ollama** HTTP on localhost.  
- **No** payment, email, or analytics vendors in v1.  

## MVP acceptance (demo script)

1. `docker compose up` → app serves home at documented port; `scripts/verify.sh` exits 0.  
2. Import **Attention Is All You Need** via arXiv ID; ingest completes within reasonable time on laptop.  
3. Open paper PDF; ask “What problem does self-attention solve?”; response includes ≥1 clickable citation matching stored text.  
4. Generate study goals; mark two complete.  
5. Generate a 5-question quiz; finish with score shown.  
6. Add a second paper; open **multi-paper chat**; ask a comparison question; citations distinguish papers.  
7. Search library for a phrase from paper 1; result opens correct paper.  
8. Confirm: no login screen, no pricing page, no payment flow.  

## Open questions

| Question | Blocking? |
|----------|-----------|
| Max PDF upload size default (e.g. 32MB vs 64MB)? | LATER |
| Persist chat forever vs retention cap? | LATER |
| Ship minimal landing at `/` vs app-only `/library`? | LATER — default: short landing + library link |
| AGPL vs MIT for repo license? | LATER |