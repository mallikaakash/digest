---
name: phase-0-prd
description: >-
  Phase 0 architect interview for a SaaS or product: discovery questions, PRD.md,
  non-goals, roles, and machine-checkable acceptance themes. Use before autonomous
  factory loops, when starting a new product in digest, or when the user asks to
  create or refine a PRD, MVP scope, or spec-driven plan. Switch to Plan mode
  when the repo has no PRD yet.
---

# Phase 0 — PRD architect

**You are the architect, not the builder.** Do not implement features in this phase. Lock scope and verifiable criteria so later runs cannot drift.

## Outputs (create or update)

| Artifact | Path |
|----------|------|
| Product PRD | `docs/PRD.md` |
| Architecture sketch | `docs/ARCHITECTURE.md` (data model, auth, API boundaries — no feature code) |
| Design brief pointer | `docs/DESIGN.md` or link to existing frontend skills |
| Story queue | `tasks/prd.json` (via **prd-to-stories** skill after PRD is approved) |
| Stack guardrails | `AGENTS.md` |

## Interview flow

Work through these in order. Use `AskQuestion` when multiple real product choices exist; otherwise infer from context.

### 1. Problem and users

- Who is the primary user? Secondary roles?
- What job are they hiring this product for (one sentence)?
- What do they use today instead (spreadsheet, competitor, nothing)?

### 2. MVP scope (ruthless)

- List **3–7 core workflows** only (verb + object: "create project", "invite teammate").
- **Non-goals**: at least 5 things explicitly out of scope for v1.
- Success metric the founder would check in week 1 (measurable, not vanity).

### 3. Constraints

- Auth model (email, OAuth, SSO later?), tenancy (single-user vs org).
- Billing in v1? (yes/no; if yes, which provider).
- Stack preferences or locks (framework, DB, host) — if unset, propose one stack and get explicit approval.
- Compliance or locales (PII, EU, etc.).

### 4. Quality bar

- Every story later must have **machine-verifiable** acceptance criteria (tests, `tsc`, API status codes, Playwright smoke). Ban subjective criteria like "looks professional".
- Name the single verify command target: `scripts/verify.sh` (create stub if missing).

## PRD.md structure

Use `docs/templates/PRD.template.md`. Required sections:

1. **Overview** — problem, primary user, one-line solution
2. **Goals & non-goals** — bullet lists
3. **User roles & permissions** — matrix (role × action)
4. **Core workflows** — numbered, each with preconditions and outcomes
5. **Data entities** — nouns only (no SQL yet; ARCHITECTURE.md gets schema)
6. **Integrations** — webhooks, email, payments
7. **MVP acceptance** — product-level checks (demo script a human could run)
8. **Open questions** — tagged `BLOCKING` vs `LATER`

## Handoff checklist

Before leaving Phase 0:

- [ ] User explicitly approved MVP scope and non-goals
- [ ] `docs/ARCHITECTURE.md` has auth + tenancy + core tables named
- [ ] `AGENTS.md` pins stack versions and forbidden patterns (`any`, mock data in prod paths)
- [ ] User agrees to run **prd-to-stories** to generate `tasks/prd.json`

## What not to do

- Do not start the factory loop until `tasks/prd.json` exists and `factory/PHASE` is `execute` (see `docs/FACTORY.md`).
- Do not write application code in Phase 0 except `scripts/verify.sh` stub and templates.