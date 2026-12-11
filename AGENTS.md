# Agent guardrails (digest)

Open-source, self-hosted paper study tool. Phase 0 locked 2025-12-11.

## Stack

- **Runtime:** Node.js 20 LTS  
- **Framework:** Next.js 15 (App Router), TypeScript strict  
- **Database:** PostgreSQL 16 + pgvector, Drizzle ORM  
- **Auth:** None v1; optional `INSTANCE_SECRET` for mutating routes  
- **Package manager:** pnpm (required)  
- **Deploy:** Docker Compose (localhost / self-host); **no billing**  

## Structure

```text
app/                 # Next.js routes + UI
app/api/v1/          # HTTP API
db/                  # Drizzle schema + migrations
storage/papers/      # PDF files (gitignored)
scripts/             # verify, factory, auto-commit
docs/                # PRD, ARCHITECTURE, DESIGN
tasks/prd.json       # factory story queue
```

## Code rules

- TypeScript strict; no `any` without documented exception in PR/story notes  
- No suppressed lint rules without issue link  
- No mock/stub data in production code paths (empty states OK)  
- No new dependencies without story acceptance criteria mentioning them  
- Citations required on all LLM answers shown to users (see ARCHITECTURE.md contract)  
- Do not add payment, OAuth, or multi-tenant RBAC unless a story explicitly requests it  

## Verification

All stories must pass before complete:

```bash
./scripts/verify.sh
```

## Frontend

- Follow `docs/DESIGN.md`  
- Use linked skills: design-taste-frontend, ui-ux-pro-max, anti-slop-design  

## Product reference

- Benchmark: `docs/PAPER_BREAKDOWN_BENCHMARK.md`  
- PRD: `docs/PRD.md`  