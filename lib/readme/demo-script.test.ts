import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const README = readFileSync(path.join(process.cwd(), "README.md"), "utf8");
const GUIDE = readFileSync(path.join(process.cwd(), "docs/DEVELOPMENT.md"), "utf8");
const PRD = readFileSync(path.join(process.cwd(), "docs/PRD.md"), "utf8");

const DEMO_STEPS: Array<{ label: string; guide: RegExp; prd: RegExp }> = [
  {
    label: "stack",
    guide: /pnpm dev.*health/i,
    prd: /pnpm dev.*health/i,
  },
  {
    label: "LLM setup",
    guide: /\/settings.*Test/i,
    prd: /\/settings.*Test/i,
  },
  {
    label: "import ingest",
    guide: /POST \/api\/v1\/papers.*ingest/i,
    prd: /POST \/api\/v1\/papers.*ingest/i,
  },
  {
    label: "cited chat",
    guide: /POST \/api\/v1\/papers\/:id\/chat/i,
    prd: /POST \/api\/v1\/papers\/:id\/chat/i,
  },
  {
    label: "goals and quiz",
    guide: /goals\/generate.*quiz\/generate/i,
    prd: /goals\/generate.*quiz/i,
  },
  {
    label: "multi-paper",
    guide: /POST \/api\/v1\/chat\/sessions/i,
    prd: /POST \/api\/v1\/chat\/sessions/i,
  },
  {
    label: "search",
    guide: /GET \/api\/v1\/search/i,
    prd: /GET \/api\/v1\/search/i,
  },
  {
    label: "no billing",
    guide: /no (login, pricing|SaaS theater)/i,
    prd: /no login, pricing/i,
  },
];

describe("Digest documentation", () => {
  it("quickstart uses pnpm install, pnpm dev, and DIGEST_DATA_DIR", () => {
    expect(README).toMatch(/pnpm install/i);
    expect(README).toMatch(/pnpm dev/i);
    expect(README).toMatch(/DIGEST_DATA_DIR/i);
    expect(README).not.toMatch(/docker compose up/i);
  });

  it("keeps installation and study instructions in the product README", () => {
    expect(README).toContain("https://digest-paper-reader.vercel.app/#downloads");
    expect(README).toContain("## Your first paper");
    expect(README).toContain("## Privacy and offline use");
    expect(README).not.toContain("/api/v1/");
  });

  it("documents demo steps 1-8 aligned with PRD and no billing single-tenant", () => {
    expect(GUIDE).toMatch(/no billing/i);
    expect(GUIDE).toMatch(/single-tenant/i);
    for (let step = 1; step <= 8; step += 1) {
      expect(GUIDE).toContain(`${step}.`);
    }
    for (const demo of DEMO_STEPS) {
      expect(GUIDE).toMatch(demo.guide);
      expect(PRD).toMatch(demo.prd);
    }
  });

  it("aligns PRD demo script paths with developer guide API routes", () => {
    const routes = [
      "POST /api/v1/papers",
      "POST /api/v1/papers/:id/ingest",
      "POST /api/v1/papers/:id/chat",
      "POST /api/v1/papers/:id/goals/generate",
      "PATCH /api/v1/goals/:goalId",
      "POST /api/v1/papers/:id/quiz/generate",
      "POST /api/v1/quizzes/:quizId/submit",
      "POST /api/v1/chat/sessions",
      "GET /api/v1/search",
    ];
    for (const route of routes) {
      expect(GUIDE).toContain(route);
      expect(PRD).toContain(route);
    }
  });
});