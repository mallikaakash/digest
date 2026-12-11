# Paper Breakdown — product benchmark (open-source digest)

Reference: [Paper Breakdown landing page](https://paperbreakdown.com/landing-page) (analyzed 2025-12-11).

**Goal for `digest`:** an open-source, self-hostable alternative that preserves the core learning loop (read → understand → verify) without proprietary lock-in on models, data, or paper corpus.

---

## Positioning

| Dimension | Paper Breakdown |
|-----------|-----------------|
| Audience | ML/CS researchers, students, practitioners keeping up with arXiv |
| Promise | “Read research 10× faster, 10× deeper” — goal-driven, multi-paper AI study |
| Proof | Social proof counters (papers studied, queries resolved); classic paper carousel |
| Monetization | Freemium; Pro from **$4.99/mo**; 24h money-back |
| Data | Claims **70,000+** CS arXiv papers indexed; daily ingestion |
| Privacy | Cookie banner: site activity + paper interactions for recommendations |

---

## Landing page information architecture

1. **Nav** — Logo, Pricing, Login  
2. **Hero** — Headline, three value bullets, metrics, dual CTA (“Read your first paper”, “Learn more”), no CC required  
3. **Problem** — “500+ ML papers/week”, friction narrative (arxiv length, no expert, give up vs 2h prerequisites)  
4. **Community** — Social proof / carousel of canonical papers (Transformer, ResNet, DDPM, …)  
5. **Features** — “Turn hours into minutes” + **12** capability cards (below)  
6. **Demo** — Play video  
7. **Pricing CTA** — “Try for free”, “See Pro plans”  

**Visual language:** Dark “starry” background, high-contrast typography, yellow/blue highlight chips on “Faster” / “Deeper”, pill CTAs, minimal chrome.

---

## Feature catalog (what the product actually does)

| # | Feature | User job | Likely implementation (inferred) |
|---|---------|----------|-----------------------------------|
| 1 | **Recommendations** | Discover what to read next | arXiv ingest + embeddings + reading history; daily feed |
| 2 | **Study with AI** | Q&A grounded in one paper | RAG over parsed PDF; user picks LLM |
| 3 | **Interactive explainers** | Intuition for architectures | LLM-generated UI widgets in chat (sliders, steps) |
| 4 | **Intelligent highlighting** | Trust + speed to source | Citations ↔ PDF regions / spans |
| 5 | **Multi-paper chat** | Compare ≤3 papers | Multi-corpus RAG; color-coded citations |
| 6 | **Study goals** | Structured path per paper | Generated checklist / learning objectives + progress |
| 7 | **Learning tracks** | Curriculum across papers | Curated sequences (field-specific) |
| 8 | **Quiz yourself** | Retention check | MCQ generation from paper content |
| 9 | **Multimodal chat** | Figures / crop-as-prompt | Screenshot tool → vision model |
| 10 | **Agentic search** | “Find papers like X for problem Y” | Agent over paper DB + graph |
| 11 | **Terminal & AI agents** | Dev workflow | CLI/MCP: papers in workspace for coding agents |
| 12 | **(Implicit)** PDF reader | Core surface | Sync scroll, selection, chat side panel |

**Dependencies they bundle:** PDF parsing, chunking, citation grounding, user accounts, usage metering (freemium), model routing, large paper index.

---

## Open-source `digest` — strategic choices

### Principles (differentiators)

- **Bring your own key (BYOK)** for LLMs; no vendor model lock-in.  
- **Self-hosted** paper library: local uploads + optional arXiv sync (user-controlled).  
- **Transparent citations**: every assistant claim links to extractable text offsets.  
- **MIT/Apache stack**; no hidden telemetry by default (opt-in analytics).  
- **CLI/MCP first-class** for the agentic-dev slice (feature 11).

### Suggested MVP (Phase 1) — smallest credible product

Matches hero promise without 70k-paper infra:

1. Add paper via **arXiv ID or PDF upload**  
2. **PDF viewer** + **chat** with citations to chunks  
3. **Study goals** — auto-generated outline + manual checkboxes  
4. **Quiz** — short MCQ set per paper (one-shot generate)  
5. **Auth** — optional; single-user local mode for v0  

**Explicit non-goals for MVP:** daily recommendation feed at scale, learning tracks catalog, agentic search across corpus, interactive widget builder, multi-paper (defer to Phase 2).

### Phase 2

- Multi-paper chat (2–3 docs)  
- Screenshot / figure multimodal prompts  
- Personal recommendation from *your* library + arXiv metadata  

### Phase 3

- Learning tracks (community JSON curricula in repo)  
- Agentic search (local index + optional shared index)  
- Terminal/MCP package published separately  

---

## Technical architecture sketch (for `docs/ARCHITECTURE.md`)

```text
┌─────────────┐     ┌──────────────┐     ┌─────────────────┐
│ Web app     │────▶│ API (TS)     │────▶│ Vector + metadata│
│ PDF UI      │     │ ingest/RAG   │     │ (SQLite/pgvector)│
└─────────────┘     └──────┬───────┘     └─────────────────┘
                           │
                    ┌──────▼───────┐
                    │ LLM providers │
                    │ (OpenAI, etc.)│
                    └──────────────┘

┌─────────────┐
│ CLI / MCP   │── same API, paper refs for agents
└─────────────┘
```

**Ingest pipeline:** PDF → text + structure (sections, figures) → chunk with headings → embed → store provenance for citations.

**Grounding contract:** Assistant messages carry `citation[]` with `{paperId, chunkId, quote, page}`; UI highlights on click.

---

## Compliance & ethics (OSS)

- Respect **arXiv API terms** and paper licenses; do not redistribute PDFs without permission where required.  
- User data: papers and chats stay on instance by default.  
- Generated quizzes/explainers are **study aids**, not substitutes for reading; surface that in UI.

---

## Next factory steps

1. Run **phase-0-prd** skill: confirm MVP/non-goals using this benchmark.  
2. **prd-to-stories** → replace placeholder `tasks/prd.json`.  
3. **DESIGN.md**: landing + reader layout inspired by benchmark visuals (not a pixel clone).  

---

## Changelog

- 2025-12-11: Initial benchmark from public landing page.