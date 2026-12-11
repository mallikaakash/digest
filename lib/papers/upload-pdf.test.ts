import fs from "node:fs/promises";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { POST } from "@/app/api/v1/papers/route";
import { closeDb, getDb } from "@/db";
import { papers } from "@/db/schema/papers";
import * as uploadPdf from "@/lib/papers/upload-pdf";
import { paperPdfPath } from "@/lib/storage/papers";

const MINIMAL_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n",
  "utf8",
);

async function postUpload(file: File, title?: string): Promise<Response> {
  const form = new FormData();
  form.append("file", file);
  if (title !== undefined) {
    form.append("title", title);
  }
  return POST(
    new Request("http://localhost/api/v1/papers", {
      method: "POST",
      body: form,
    }),
  );
}

describe("POST /api/v1/papers (PDF upload)", () => {
  const createdIds: string[] = [];

  afterAll(async () => {
    const db = getDb();
    for (const id of createdIds) {
      await db.delete(papers).where(eq(papers.id, id));
      await fs.unlink(paperPdfPath(id)).catch(() => undefined);
    }
    await closeDb();
  });

  it("returns 400 for non-PDF with error shape", async () => {
    const file = new File(["hello"], "notes.txt", { type: "text/plain" });
    const res = await postUpload(file, "Notes");
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe("invalid_pdf");
  });

  it("returns 413 when file exceeds size limit", async () => {
    const large = Buffer.alloc(600, 0x25);
    large.write("%PDF-", 0, "utf8");
    const form = new FormData();
    form.append("file", new File([large], "big.pdf", { type: "application/pdf" }));
    form.append("title", "Too big");

    const result = await uploadPdf.importPaperFromUpload(form, { maxBytes: 512 });

    expect(result).toMatchObject({
      httpStatus: 413,
      code: "file_too_large",
    });
  });

  it("returns 201 and persists upload paper with file path", async () => {
    const file = new File([MINIMAL_PDF], "sample.pdf", { type: "application/pdf" });
    const res = await postUpload(file, "Sample upload");
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };
    createdIds.push(id);

    const db = getDb();
    const [row] = await db
      .select({
        source: papers.source,
        filePath: papers.filePath,
        title: papers.title,
      })
      .from(papers)
      .where(eq(papers.id, id));
    expect(row.source).toBe("upload");
    expect(row.title).toBe("Sample upload");
    expect(row.filePath).toContain(`storage/papers/${id}.pdf`);

    const stat = await fs.stat(paperPdfPath(id));
    expect(stat.size).toBeGreaterThan(0);
  });
});