import fs from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { GET } from "@/app/api/v1/papers/[id]/file/route";
import { POST as ingestPost } from "@/app/api/v1/papers/[id]/ingest/route";
import { closeDb, getDb } from "@/db";
import { papers } from "@/db/schema/papers";
import { paperPdfPath, paperPdfRelativePath } from "@/lib/storage/papers";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");

describe("GET /api/v1/papers/:id/file", () => {
  const createdIds: string[] = [];

  afterAll(async () => {
    const db = getDb();
    for (const id of createdIds) {
      await db.delete(papers).where(eq(papers.id, id));
      await fs.unlink(paperPdfPath(id)).catch(() => undefined);
    }
    await closeDb();
  });

  it("returns application/pdf for ready paper", async () => {
    const db = getDb();
    const [paper] = await db
      .insert(papers)
      .values({
        source: "upload",
        title: "File route test",
        ingestStatus: "pending",
      })
      .returning();
    createdIds.push(paper.id);

    await fs.copyFile(FIXTURE_PDF, paperPdfPath(paper.id));
    await db
      .update(papers)
      .set({ filePath: paperPdfRelativePath(paper.id) })
      .where(eq(papers.id, paper.id));

    await ingestPost(new Request("http://localhost"), {
      params: Promise.resolve({ id: paper.id }),
    });

    const response = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: paper.id }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    const body = Buffer.from(await response.arrayBuffer());
    expect(body.subarray(0, 4).toString("utf8")).toBe("%PDF");
  });
});