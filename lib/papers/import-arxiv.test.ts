import fs from "node:fs/promises";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { POST } from "@/app/api/v1/papers/route";
import { closeDb, getDb } from "@/db";
import { papers } from "@/db/schema/papers";
import { paperPdfPath } from "@/lib/storage/papers";

const TEST_ARXIV_ID = "1706.03762";

async function postPaper(arxivId: string): Promise<Response> {
  return POST(
    new Request("http://localhost/api/v1/papers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ arxivId }),
    }),
  );
}

describe("POST /api/v1/papers (arXiv import)", () => {
  const createdIds: string[] = [];

  afterAll(async () => {
    const db = getDb();
    for (const id of createdIds) {
      await db.delete(papers).where(eq(papers.id, id));
      await fs.unlink(paperPdfPath(id)).catch(() => undefined);
    }
    await closeDb();
  });

  it("returns 400 for invalid arxivId with error shape", async () => {
    const res = await postPaper("!!!not-an-arxiv-id!!!");
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe("invalid_arxiv_id");
    expect(typeof body.error.message).toBe("string");
  });

  it("creates paper, stores PDF, and is idempotent", async () => {
    const db = getDb();
    const stale = await db
      .select({ id: papers.id })
      .from(papers)
      .where(eq(papers.arxivId, TEST_ARXIV_ID));
    for (const row of stale) {
      await db.delete(papers).where(eq(papers.id, row.id));
      await fs.unlink(paperPdfPath(row.id)).catch(() => undefined);
    }

    const first = await postPaper(TEST_ARXIV_ID);
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as { id: string };
    expect(firstBody.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    createdIds.push(firstBody.id);

    const pdfStat = await fs.stat(paperPdfPath(firstBody.id));
    expect(pdfStat.size).toBeGreaterThan(1024);

    const second = await postPaper(TEST_ARXIV_ID);
    expect(second.status).toBe(200);
    const secondBody = (await second.json()) as { id: string };
    expect(secondBody.id).toBe(firstBody.id);
  }, 120_000);
});