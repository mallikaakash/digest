# Architecture

**Status:** locked (revised 2025-12-11)  
**PRD:** docs/PRD.md

## Stack (pinned)

| Layer | Choice | Notes |
|-------|--------|-------|
| Runtime | Node.js 22.13+ | Matches Next.js 15 |
| App framework | Next.js 15 (App Router) | UI + Route Handlers for API |
| Language | TypeScript 5.x strict | No `any` without documented exception |
| Package manager | pnpm 9+ | Workspace root |
| Styling | Tailwind CSS 4.x + shadcn/ui | Per DESIGN.md |
| **Database** | **SQLite 3** (single file under `DIGEST_DATA_DIR`) | Relational metadata + settings |
| **Vectors** | **sqlite-vec** (preferred) | Chunk embeddings + ANN in same DB file; LanceDB acceptable fallback per story |
| **SQL access** | Migrations in repo | Thin repositories or Drizzle-on-SQLite; **no Postgres / pgvector** in target state |
| PDF render | pdf.js (client) | Viewer only |
| PDF text extract | `unpdf` / pdfjs server | Page numbers required for cites |
| **Embeddings** | SQLite FTS5 with BM25, Ollama embedding API or OpenAI-compatible `/embeddings` | Configured alongside chat in settings |
| **LLM** | Off by default, with Anthropic Messages, Ollama and OpenAI-compatible adapters | JSON response with `content` + `citedChunkIds` |
| Auth | **None (v1)** | Optional `INSTANCE_SECRET` on mutating routes |
| Hosting target | **Local Node process** | `pnpm dev` / `pnpm start`; optional homelab with same layout |
| Billing | None | — |

### Local layout

```text
{DIGEST_DATA_DIR}/          # default ./data (gitignored)
  digest.db                 # SQLite + sqlite-vec
  papers/                   # PDF bytes (may symlink storage/papers during migration)
  secrets.json              # optional BYOK; mode 600; never committed
```

## Tenancy and auth

- **Tenancy model:** Single-tenant per deployment. One logical “reader”; all rows belong to the instance.  
- **Session / token strategy:** If `INSTANCE_SECRET` is unset, local trust (dev loopback). If set, require `Authorization: Bearer <secret>` on mutating routes and LLM settings changes.  
- **RBAC roles:** Not in v1.  

## Data model (core)

Unchanged from product view:

```text
Paper 1--* Chunk (with embedding vector)
Paper 1--* StudyGoal
Paper 1--* Quiz 1--* QuizQuestion
Quiz 1--* QuizAttempt
ChatThread *--* Paper (junction, max 3 for multi)
ChatThread 1--* Message
Settings (singleton)
```

Physical storage: normalized tables in SQLite; vectors in sqlite-vec virtual table or blob column per implementation story.

### Citation contract (API + UI)

Assistant messages return:

```json
{
  "content": "...",
  "citations": [
    {
      "paperId": "uuid",
      "chunkId": "uuid",
      "quote": "verbatim excerpt",
      "page": 4,
      "section": "Introduction"
    }
  ]
}
```

UI maps `chunkId` → PDF highlight or sidebar quote. Multi-paper chats add `paperId` chip color per paper.

## API conventions

- **Base path:** `/api/v1/` (Route Handlers under `app/api/v1/...`)  
- **Error shape:** `{ "error": { "code": "string", "message": "string" } }` with appropriate HTTP status  
- **Idempotency:** arXiv import by idempotent `arxivId` — second POST returns existing paper if already ingested  
- **Long jobs:** Ingest and embed may be async; paper has `ingestStatus`: `pending` | `processing` | `ready` | `failed`  

### Core endpoints (unchanged)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/v1/health` | SQLite reachable + vector extension loaded |
| GET/POST | `/api/v1/papers` | List / create (arxiv body or upload) |
| GET/DELETE | `/api/v1/papers/:id` | Detail / remove |
| POST | `/api/v1/papers/:id/ingest` | Re-run ingest |
| GET | `/api/v1/papers/:id/file` | PDF bytes |
| POST | `/api/v1/papers/:id/chat` | JSON chat single-paper |
| POST | `/api/v1/chat/sessions` | Multi-paper session |
| POST | `/api/v1/chat/sessions/:id/messages` | Multi-paper message |
| POST | `/api/v1/papers/:id/goals/generate` | Study goals |
| PATCH | `/api/v1/goals/:id` | Toggle complete |
| POST | `/api/v1/papers/:id/quiz/generate` | MCQ set |
| POST | `/api/v1/quizzes/:id/submit` | Grade attempt |
| GET | `/api/v1/search` | `q` semantic + keyword over library |
| GET/PATCH | `/api/v1/settings` | LLM + embedding config |
| POST | `/api/v1/settings/test` | Reachability for chat provider; extend to embedding probe |

## Model configuration

The desktop launcher opens Settings on first run. The built-in signed word-frequency index requires no model. Chat is optional. Provider settings live in SQLite, with separate endpoints for chat and embeddings. The server reads credentials from an endpoint-bound local file or the explicitly configured environment endpoint. Settings responses expose only configuration flags.

Chat transport adapters live in `lib/llm/adapters.ts`. Each adapter builds headers, a path and a request body and extracts the text response. The study features share a JSON parser and citation handling. Embedding providers implement `embedDocuments` in `lib/embeddings/provider.ts`. Reindex when switching embedding spaces.

## Ingest pipeline

```text
PDF bytes → text extraction (per page) → section heuristic → sentence-aware chunks (up to 1,800 characters)
→ index with FTS5 and optionally request embeddings → store passages and optional vectors → paper.ingestStatus = ready
```

arXiv path: resolve PDF URL → download to data `papers/{id}.pdf` → same pipeline.

## Retrieval

Hybrid **keyword** (SQL `LIKE` / FTS if added) + **vector** (sqlite-vec distance) scoped by `paperId` or library-wide for search. Same ranking intent as current pgvector + ILIKE merge.

## Security checklist

- [x] No multi-user data isolation required v1 (single tenant)  
- [ ] Validate `INSTANCE_SECRET` on mutating routes when env set  
- [ ] Sanitize uploaded PDFs (size, MIME); store outside web root  
- [ ] Rate-limit chat endpoints lightly (per-IP) to prevent accidental loops  
- [ ] Never log API keys; prefer data-dir secrets file with restricted permissions  
- [ ] Webhook signature verification — N/A v1  

## Deployment

**Target:** no Compose file required.

```bash
pnpm install
cp .env.example .env   # optional: INSTANCE_SECRET, DIGEST_DATA_DIR
pnpm dev               # http://localhost:3000
```

Env:

| Variable | Purpose |
|----------|---------|
| `DIGEST_DATA_DIR` | SQLite + PDFs (default `./data`) |
| `INSTANCE_SECRET` | Optional write auth |
| `OPENAI_API_KEY` | Optional BYOK |
| `OLLAMA_BASE_URL` | Default Ollama host |

## Migration note (Postgres → SQLite)

Legacy `drizzle/` SQL and excluded `db/schema/*` Postgres definitions may remain for history; agents should not extend Postgres-specific features.

## Out of scope for architecture doc

Exact embedding dimensions, FTS vs LIKE, and Drizzle-vs-raw-SQL choice are left to implementation stories.