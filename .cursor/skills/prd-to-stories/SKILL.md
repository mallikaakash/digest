---
name: prd-to-stories
description: >-
  Convert an approved docs/PRD.md and docs/ARCHITECTURE.md into tasks/prd.json
  user stories with atomic, machine-verifiable acceptance criteria. Use after
  Phase 0 PRD approval, before starting the factory loop or Ralph-style runs.
---

# PRD → prd.json

Turn the human PRD into a **queue of vertical slices** sized for one agent context window each.

## Input

- `docs/PRD.md` (approved)
- `docs/ARCHITECTURE.md` (auth, schema, API conventions)
- Optional: `AGENTS.md` for stack-specific criteria

## Output

Write **`tasks/prd.json`** matching `tasks/prd.schema.json`.

## Story rules

1. **One story = one vertical slice** (migration + API + UI hook + test when applicable).
2. **Priority**: integer, lower = sooner. Order: foundation (repo, auth shell, schema) → core workflows → polish.
3. **acceptanceCriteria**: only objectively checkable items, e.g.:
   - `pnpm exec tsc --noEmit` exits 0
   - `POST /api/projects` returns 201 with valid body (integration test)
   - Playwright: `/login` has no console errors
4. Ban: "UI looks good", "responsive design", "clean code" without a check.
5. **dependsOn**: optional array of story `id`s that must have `passes: true` first.
6. Cap **12–20 stories** for first MVP queue; push nice-to-haves to `backlog` array in the same file.

## Example story shape

```json
{
  "id": "US-003",
  "title": "Projects table + POST /api/projects",
  "description": "Org-scoped projects with RLS",
  "acceptanceCriteria": [
    "Migration applies cleanly on empty DB",
    "Integration test: member can create project in own org",
    "Integration test: member cannot create in other org",
    "scripts/verify.sh exits 0"
  ],
  "priority": 3,
  "passes": false,
  "notes": ""
}
```

## Process

1. Read PRD workflows; map each to 1–3 stories max.
2. Draft full `tasks/prd.json`; show story count and dependency graph in chat.
3. After user approval, write file and set `factory/PHASE` to `execute` in `docs/FACTORY.md` frontmatter or `factory/PHASE` file.
4. Append summary to `factory/progress.txt`.

## Completion signal during factory runs

When an implementer finishes a story, they run:

```bash
./scripts/mark-story-complete.sh US-XXX
```

Do not hand-edit `passes` without running verify first.