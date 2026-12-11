import fs from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { GET } from "@/app/api/v1/search/route";
import { POST as ingestPost } from "@/app/api/v1/papers/[id]/ingest/route";
import { closeDb, getDb } from "@/db";
import { chunks } from "@/db/schema/chunks";
import { papers } from "@/db/schema/papers";
import { searchLibrary } from "@/lib/search/library-search";
import { paperPdfPath, paperPdfRelativePath } from "@/lib/storage/papers";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");
const FIXTURE_PHRASE = "Digest ingest fixture text";

async function seedReadyPaper(title: string): Promise<string> {
  const db = getDb();
  const [paper] = await db
    .insert(papers)
    .values({
      source: "upload",
      title,
      ingestStatus: "pending",
    })
    .returning();
  await fs.copyFile(FIXTURE_PDF, paperPdfPath(paper.id));
  await db
    .update(papers)
    .set({ filePath: paperPdfRelativePath(paper.id) })
    .where(eq(papers.id, paper.id));

  await ingestPost(new Request("http://localhost"), {
    params: Promise.resolve({ id: paper.id }),
  });

  return paper.id;
}

describe("GET /api/v1/search", () => {
  const createdIds: string[] = [];

  afterAll(async () => {
    const db = getDb();
    for (const id of createdIds) {
      await db.delete(papers).where(eq(papers.id, id));
      await fs.unlink(paperPdfPath(id)).catch(() => undefined);
    }
    await closeDb();
  });

  it("returns empty array with 200 when no chunks are indexed", async () => {
    const db = getDb();
    await db.delete(chunks);

    const response = await GET(new Request("http://localhost/api/v1/search?q=anything"));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { results: unknown[] };
    expect(body.results).toEqual([]);
  });

  it("returns ranked paperId and snippet; fixture phrase ranks in top 3", async () => {
    const title = `Search fixture ${Date.now()}`;
    const paperId = await seedReadyPaper(title);
    createdIds.push(paperId);

    const results = await searchLibrary(FIXTURE_PHRASE);
    const topThree = results.slice(0, 3).map((row) => row.paperId);
    expect(topThree).toContain(paperId);
    expect(results[0]).toEqual(
      expect.objectContaining({
        paperId: expect.any(String),
        snippet: expect.any(String),
      }),
    );

    const response = await GET(
      new Request(`http://localhost/api/v1/search?q=${encodeURIComponent(FIXTURE_PHRASE)}`),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { results: Array<{ paperId: string; snippet: string }> };
    expect(body.results.some((row) => row.paperId === paperId)).toBe(true);
    expect(body.results[0]).toHaveProperty("snippet");
  });
});