# Design system — digest

**Aesthetic direction:** Dark, research-focused “night sky” marketing shell; calm, high-contrast **reader** UI (Paper Breakdown–inspired, not a pixel clone). Open-source credibility: no fake metrics, no pricing theater.

**Skills:** `anti-slop-design`, `design-taste-frontend`, `ui-ux-pro-max` before new UI.

## Tokens

- **Background / foreground:** Near-black `#0a0a0b` / off-white `#f4f4f5`; reader chrome slightly lifted `#141416`  
- **Accent (one primary):** Electric blue `#3b82f6` for links, focus, citation chips; sparing yellow `#facc15` for highlights only (e.g. “Faster”-style emphasis on landing)  
- **Radius scale:** `sm` 6px, `md` 10px, `pill` 9999px for CTAs  
- **Spacing rhythm:** 4px base; section gaps 24 / 48 / 96  

## Typography

- **Display / UI:** `Geist` or `Inter` — display for landing hero, UI for app  
- **Scale:** Hero 48–56px; h1 32px; body 16px; caption 13px metadata  

## Layout

- **Max content width:** 1120px marketing; reader uses full width with split pane  
- **App shell:** Library = top nav (logo, search, settings) + list/grid; Reader = **left PDF / right chat** (resizable); mobile stacks PDF above chat  
- **Marketing `/`:** Hero → problem → feature grid (expanded MVP features) → CTA “Add your first paper” → **no pricing section**  

## Motion

- Micro-interactions 120–180ms, `transform`/`opacity` only  
- Citation scroll-into-view in PDF: smooth scroll, respect `prefers-reduced-motion`  

## Components

- **Primitive library:** shadcn/ui + Tailwind  
- **Citation chip:** paper color dot + truncated quote; click syncs PDF  
- **Ingest status badge:** pending / processing / ready / failed  
- **Forbidden:** raw hex in components (use tokens), arbitrary `p-[13px]`, emoji as icons, fake social-proof counters  

## Key screens

1. **Landing** — starfield or subtle grain (CSS, no heavy video); primary CTA to library  
2. **Library** — cards: title, arXiv id, ingest status, last opened  
3. **Reader** — pdf.js + message list + composer; goals/quiz in tabs or drawer  
4. **Settings** — BYOK fields, Ollama base URL, test connection button  
5. **Multi-paper session** — paper picker (max 3), unified chat with colored cites  

## Anti-slop

- One primary CTA per view  
- Real empty states (“No papers yet — paste an arXiv ID”)  
- Disclose: AI study aids; verify against PDF  