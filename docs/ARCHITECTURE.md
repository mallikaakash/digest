# Architecture

**Status:** locked  
**PRD:** docs/PRD.md

## Stack (pinned)

| Layer | Choice | Notes |
|-------|--------|-------|
| Runtime | Node.js 20 LTS | Matches Next.js 15 |
| App framework | Next.js 15 (App Router) | UI + Route Handlers for API |
| Language | TypeScript 5.x strict | No `any` without documented exception |
| Package manager | pnpm 9+ | Workspace root |
| Styling | Tailwind CSS 4.x + shadcn/ui | Per DESIGN.md |
| Database | PostgreSQL 16 + **pgvector** | Single DB for relational + vectors |
| ORM | Drizzle ORM | Migrations in repo |
| PDF render | pdf.js (client) | Viewer only |
| PDF text extract | server library TBD per story (e.g. `pdfjs-dist` legacy build or `unpdf`) | Must preserve page numbers for cites |
| Embeddings | Provider-configurable; default OpenAI-compatible `text-embedding-3-small` or Ollama embedding model | Stored in `chunks.embedding` |
| LLM | OpenAI-compatible chat + Ollama `/api/chat` | BYOK via env or settings table |
| Auth | **None (v1)** | Optional `INSTANCE_SECRET` on mutating routes |
| Hosting target | **Self-hosted Docker Compose** | `localhost` dev + same compose for homelab |
| Billing | None | — |

## Tenancy and auth

- **Tenancy model:** Single-tenant per deployment. One logical “reader”; all rows belong to the instance.  
- **Session / token strategy:** If `INSTANCE_SECRET` is unset, local trust (dev loopback). If set, require `Authorization: Bearer <secret>` or HttpOnly cookie set via one-time setup form for write routes and LLM config.  
- **RBAC roles:** Not in v1.  

## Data model (core)

```text
Paper 1--* Chunk
Paper 1--* StudyGoal
Paper 1--* Quiz 1--* QuizQuestion
Quiz 1--* QuizAttempt
ChatThread *--* Paper (junction, max 3 for multi)
ChatThread 1--* Message
Settings (singleton row or key-value)
```

### Tables (names only)

- `papers`  
- `chunks` (with `vector` column pgvector)  
- `chat_threads`  
- `chat_thread_papers`  
- `messages`  
- `study_goals`  
- `quizzes`, `quiz_questions`, `quiz_attempts`  
- `settings`  
- `drizzle_migrations` (tooling)  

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

### Core endpoints (names only; per-story detail in prd.json)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/v1/health` | DB + vector extension check |
| GET/POST | `/api/v1/papers` | List / create (arxiv body or upload) |
| GET/DELETE | `/api/v1/papers/:id` | Detail / remove |
| POST | `/api/v1/papers/:id/ingest` | Re-run ingest |
| GET | `/api/v1/papers/:id/file` | PDF bytes |
| POST | `/api/v1/papers/:id/chat` | Stream or JSON chat single-paper |
| POST | `/api/v1/chat/sessions` | Multi-paper session |
| POST | `/api/v1/chat/sessions/:id/messages` | Multi-paper message |
| POST | `/api/v1/papers/:id/goals/generate` | Study goals |
| PATCH | `/api/v1/goals/:id` | Toggle complete |
| POST | `/api/v1/papers/:id/quiz/generate` | MCQ set |
| POST | `/api/v1/quizzes/:id/submit` | Grade attempt |
| GET | `/api/v1/search` | `q` semantic + keyword over library |
| GET/PATCH | `/api/v1/settings` | LLM + embedding config |

## Ingest pipeline

```text
PDF bytes → text extraction (per page) → section heuristic → chunk (target ~800 tokens)
→ embed batch → insert chunks → paper.ingestStatus = ready
```

arXiv path: resolve PDF URL → download to `storage/papers/{id}.pdf` → same pipeline.

## Security checklist

- [x] No multi-user data isolation required v1 (single tenant)  
- [ ] Validate `INSTANCE_SECRET` on mutating routes when env set  
- [ ] Sanitize uploaded PDFs (size, MIME); store outside web root  
- [ ] Rate-limit chat endpoints lightly (per-IP) to prevent accidental loops  
- [ ] Never log API keys; keys from env preferred over DB  
- [ ] Webhook signature verification — N/A v1  

## Deployment

`docker-compose.yml`:

- Service `db`: postgres:16 image with pgvector  
- Service `app`: Next.js production or dev mount  
- Volume for `storage/papers` and DB data  

Env: `DATABASE_URL`, `INSTANCE_SECRET` (optional), `OPENAI_API_KEY` (optional), `OLLAMA_BASE_URL` (optional).

## Out of scope for architecture doc

Per-feature UI components and exact embedding dimensions are chosen in implementation stories.