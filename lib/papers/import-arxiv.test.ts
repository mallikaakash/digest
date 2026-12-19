import { current } from "@/lib/indexing/source";
import fs from "node:fs/promises";
import { afterAll, describe, expect, it } from "vitest";

import { POST } from "@/app/api/v1/papers/route";
import { closeDb } from "@/db";
import { deletePaperById, findPaperByArxivId } from "@/lib/papers/repository";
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
    for (const id of createdIds) {
      deletePaperById(id);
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

  it("creates paper, pins a source or stores fallback PDF, and is idempotent", async () => {
    const stale = findPaperByArxivId(TEST_ARXIV_ID);
    if (stale) {
      deletePaperById(stale.id);
      await fs.unlink(paperPdfPath(stale.id)).catch(() => undefined);
    }

    const first = await postPaper(TEST_ARXIV_ID);
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as { id: string };
    expect(firstBody.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    createdIds.push(firstBody.id);

    const source = current(firstBody.id)?.source;
    if (source) {
      expect(source.arxiv).toMatch(/^1706\.03762v\d+$/);
      expect(source.blocks.length).toBeGreaterThan(1);
      await expect(fs.stat(paperPdfPath(firstBody.id))).rejects.toThrow();
    } else {
      const pdfStat = await fs.stat(paperPdfPath(firstBody.id));
      expect(pdfStat.size).toBeGreaterThan(1024);
    }

    const second = await postPaper(TEST_ARXIV_ID);
    expect(second.status).toBe(200);
    const secondBody = (await second.json()) as { id: string };
    expect(secondBody.id).toBe(firstBody.id);
  }, 120_000);
});
