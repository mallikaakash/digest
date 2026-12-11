import path from "node:path";
import fs from "node:fs/promises";
import { afterAll, describe, expect, it, vi } from "vitest";

import { closeDb } from "@/db";
import { listChunksForPaper } from "@/lib/chunks/repository";
import { runPaperIngest } from "@/lib/ingest/run";
import { findPaperById, insertPaper, updatePaper } from "@/lib/papers/repository";
import { patchSettingsRow } from "@/lib/settings/store";
import { cleanupPaperArtifacts } from "@/lib/test/seed-paper";
import { paperPdfPath, paperPdfRelativePath } from "@/lib/storage/papers";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");

function fakeOllamaVector(seed: number): number[] {
  const vector = new Array<number>(768).fill(0);
  for (let i = 0; i < vector.length; i += 1) {
    vector[i] = Math.sin(seed + i) * 0.01;
  }
  return vector;
}

describe("Ollama embeddings ingest", () => {
  const createdIds: string[] = [];
  const previousKey = process.env.OPENAI_API_KEY;
  const previousProvider = process.env.EMBEDDING_PROVIDER;

  afterAll(async () => {
    for (const id of createdIds) {
      await cleanupPaperArtifacts(id);
    }
    if (previousKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = previousKey;
    }
    if (previousProvider === undefined) {
      delete process.env.EMBEDDING_PROVIDER;
    } else {
      process.env.EMBEDDING_PROVIDER = previousProvider;
    }
    await closeDb();
  });

  it("ingests with Ollama embeddings when configured without OPENAI_API_KEY", async () => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.EMBEDDING_PROVIDER;

    await patchSettingsRow({
      llmProvider: "ollama",
      chatBaseUrl: "http://127.0.0.1:11434",
      embeddingProvider: "ollama",
      embeddingModel: "nomic-embed-text",
    });

    const paper = insertPaper({
      source: "upload",
      title: "Ollama embed fixture",
      ingestStatus: "pending",
    });
    createdIds.push(paper.id);
    await fs.copyFile(FIXTURE_PDF, paperPdfPath(paper.id));
    updatePaper(paper.id, { filePath: paperPdfRelativePath(paper.id) });

    let embedCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        const url = typeof input === "string" ? input : input.url;
        if (url.includes("/api/embed")) {
          embedCalls += 1;
          return new Response(
            JSON.stringify({ embeddings: [fakeOllamaVector(embedCalls)] }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({}), { status: 404 });
      }),
    );

    try {
      const result = await runPaperIngest(paper.id);
      expect(result.status).toBe("ready");
      expect(embedCalls).toBeGreaterThan(0);

      const ready = findPaperById(paper.id);
      expect(ready?.ingestStatus).toBe("ready");

      const chunks = listChunksForPaper(paper.id);
      expect(chunks.length).toBeGreaterThan(0);
      for (const chunk of chunks) {
        expect(chunk.embedding?.length).toBe(1536);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});