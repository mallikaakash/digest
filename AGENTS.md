# Agent guardrails (digest)

Open-source, local-first paper study tool. PRD approved 2025-12-11 (local SQLite stack).

## Stack

- **Runtime:** Node.js 20 LTS  
- **Framework:** Next.js 15 (App Router), TypeScript strict  
- **Database:** SQLite under `DIGEST_DATA_DIR` + **sqlite-vec**  
- **Auth:** None v1; optional `INSTANCE_SECRET` for mutating routes  
- **Package manager:** pnpm (required)  
- **Run:** `pnpm dev` — **no Docker**  
- **LLM:** Ollama default; OpenAI-compatible BYOK — configure at `/settings`  
- **Deploy:** local / self-host single process; **no billing**  

## Structure

```text
app/                 # Next.js routes + UI
app/api/v1/          # HTTP API
db/                  # schema + migrations (SQLite target)
data/                # local DB + PDFs (gitignored)
storage/papers/      # legacy PDF path during migration
scripts/             # verify, factory, auto-commit
docs/                # PRD, ARCHITECTURE, DESIGN
tasks/prd.json       # factory story queue (US-020+ = local migration)
```

## Code rules

- TypeScript strict; no `any` without documented exception in PR/story notes  
- No suppressed lint rules without issue link  
- No mock/stub data in production code paths (empty states OK)  
- No new dependencies without story acceptance criteria mentioning them  
- Citations required on all LLM answers shown to users (see ARCHITECTURE.md contract)  
- Do not add payment, OAuth, multi-tenant RBAC, or **new Postgres/Docker** requirements unless a story explicitly requests it  

## Verification

All stories must pass before complete:

```bash
./scripts/verify.sh
```

Verify runs without Docker.

## Frontend

- Follow `docs/DESIGN.md`  
- Use linked skills: design-taste-frontend, ui-ux-pro-max, anti-slop-design  

## Product reference

- Benchmark: `docs/PAPER_BREAKDOWN_BENCHMARK.md`  
- PRD: `docs/PRD.md`  