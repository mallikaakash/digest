import fs from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { POST as ingestPost } from "@/app/api/v1/papers/[id]/ingest/route";
import { closeDb, getDb } from "@/db";
import { chunks } from "@/db/schema/chunks";
import { papers } from "@/db/schema/papers";
import { runPaperIngest } from "@/lib/ingest/run";
import { paperPdfPath, paperPdfRelativePath } from "@/lib/storage/papers";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");

describe("paper ingest pipeline", () => {
  const createdIds: string[] = [];

  afterAll(async () => {
    const db = getDb();
    for (const id of createdIds) {
      await db.delete(papers).where(eq(papers.id, id));
      await fs.unlink(paperPdfPath(id)).catch(() => undefined);
    }
    await closeDb();
  });

  it("marks failed ingest with retriable error when PDF is missing", async () => {
    const db = getDb();
    const [paper] = await db
      .insert(papers)
      .values({
        source: "upload",
        title: "Missing file",
        ingestStatus: "pending",
      })
      .returning();
    createdIds.push(paper.id);

    const result = await runPaperIngest(paper.id);
    expect(result.status).toBe("failed");

    const [row] = await db.select().from(papers).where(eq(papers.id, paper.id));
    expect(row.ingestStatus).toBe("failed");
    expect(row.ingestError).toMatch(/ENOENT|not found|no such file/i);
  });

  it("extracts, chunks, embeds, and sets paper ready", async () => {
    const db = getDb();
    const [paper] = await db
      .insert(papers)
      .values({
        source: "upload",
        title: "Fixture",
        ingestStatus: "pending",
      })
      .returning();
    createdIds.push(paper.id);

    await fs.copyFile(FIXTURE_PDF, paperPdfPath(paper.id));
    await db
      .update(papers)
      .set({ filePath: paperPdfRelativePath(paper.id) })
      .where(eq(papers.id, paper.id));

    const viaApi = await ingestPost(new Request("http://localhost"), {
      params: Promise.resolve({ id: paper.id }),
    });
    expect(viaApi.status).toBe(200);

    const [readyPaper] = await db.select().from(papers).where(eq(papers.id, paper.id));
    expect(readyPaper.ingestStatus).toBe("ready");
    expect(readyPaper.ingestError).toBeNull();

    const paperChunks = await db.select().from(chunks).where(eq(chunks.paperId, paper.id));
    expect(paperChunks.length).toBeGreaterThan(0);
    for (const chunk of paperChunks) {
      expect(chunk.embedding).toBeTruthy();
      expect(chunk.embedding?.length).toBe(1536);
    }
  });
});