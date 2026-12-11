import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { POST as ingestPost } from "@/app/api/v1/papers/[id]/ingest/route";
import { closeDb } from "@/db";
import { listChunksForPaper } from "@/lib/chunks/repository";
import { runPaperIngest } from "@/lib/ingest/run";
import { findPaperById, insertPaper, updatePaper } from "@/lib/papers/repository";
import { cleanupPaperArtifacts } from "@/lib/test/seed-paper";
import { paperPdfPath, paperPdfRelativePath } from "@/lib/storage/papers";
import fs from "node:fs/promises";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");

describe("paper ingest pipeline", () => {
  const createdIds: string[] = [];

  afterAll(async () => {
    for (const id of createdIds) {
      await cleanupPaperArtifacts(id);
    }
    await closeDb();
  });

  it("marks failed ingest with retriable error when PDF is missing", async () => {
    const paper = insertPaper({
      source: "upload",
      title: "Missing file",
      ingestStatus: "pending",
    });
    createdIds.push(paper.id);

    const result = await runPaperIngest(paper.id);
    expect(result.status).toBe("failed");

    const row = findPaperById(paper.id);
    expect(row?.ingestStatus).toBe("failed");
    expect(row?.ingestError).toMatch(/ENOENT|not found|no such file/i);
  });

  it("extracts, chunks, embeds, and sets paper ready", async () => {
    const paper = insertPaper({
      source: "upload",
      title: "Fixture",
      ingestStatus: "pending",
    });
    createdIds.push(paper.id);

    await fs.copyFile(FIXTURE_PDF, paperPdfPath(paper.id));
    updatePaper(paper.id, { filePath: paperPdfRelativePath(paper.id) });

    const viaApi = await ingestPost(new Request("http://localhost"), {
      params: Promise.resolve({ id: paper.id }),
    });
    expect(viaApi.status).toBe(200);

    const readyPaper = findPaperById(paper.id);
    expect(readyPaper?.ingestStatus).toBe("ready");
    expect(readyPaper?.ingestError).toBeNull();

    const paperChunks = listChunksForPaper(paper.id);
    expect(paperChunks.length).toBeGreaterThan(0);
    for (const chunk of paperChunks) {
      expect(chunk.embedding).toBeTruthy();
      expect(chunk.embedding?.length).toBe(1536);
    }
  });
});