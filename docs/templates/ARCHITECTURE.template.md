# Architecture

**Status:** draft | locked  
**PRD:** docs/PRD.md

## Stack (pinned)

| Layer | Choice | Notes |
|-------|--------|-------|
| App framework | | |
| Database | | |
| Auth | | |
| Hosting | | |

## Tenancy and auth

- Tenancy model:
- Session / token strategy:
- RBAC roles:

## Data model (core)

```text
[entity] -- [relation] --> [entity]
```

### Tables (names only)

-

## API conventions

- Base path:
- Error shape:
- Idempotency (webhooks):

## Security checklist

- [ ] Row-level or org scoping on all tenant data
- [ ] Webhook signature verification
- [ ] Rate limits on auth endpoints

## Out of scope for architecture doc

Feature-level endpoints are defined per story in `tasks/prd.json`.