# Agent guardrails (digest)

Fill during **phase-0-prd**. The factory loop must not violate these.

## Stack

<!-- Pin versions when chosen -->

- **Runtime:**
- **Framework:**
- **Database:**
- **Auth:**
- **Package manager:** pnpm (preferred)

## Structure

<!-- Folder layout -->

## Code rules

- TypeScript strict; no `any` without documented exception
- No suppressed lint rules without issue link
- No mock/stub data in production code paths
- No new dependencies without story acceptance criteria mentioning them

## Verification

All stories must pass before complete:

```bash
./scripts/verify.sh
```

## Frontend

- Follow `docs/DESIGN.md` when present
- Use linked skills: design-taste-frontend, ui-ux-pro-max, anti-slop-design