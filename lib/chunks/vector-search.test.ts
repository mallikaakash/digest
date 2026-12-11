import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { getEmbeddingProvider } from "@/lib/embeddings/provider";
import { retrieveChunksForPaper } from "@/lib/chat/retrieve-chunks";
import { insertChunks, searchChunksByVector } from "@/lib/chunks/repository";
import { insertPaper, deletePaperById } from "@/lib/papers/repository";
import { closeSqliteDb } from "@/lib/db/sqlite/client";

describe("sqlite-vec chunk retrieval", () => {
  it("indexes embeddings in chunk_vectors and answers KNN queries", async () => {
    const paper = insertPaper({ source: "upload", title: "Vec index test" });
  try {
    const embeddingProvider = await getEmbeddingProvider();
    const near = await embeddingProvider.embedDocuments(["attention mechanism transformers"]);
    const far = await embeddingProvider.embedDocuments(["unrelated cooking recipe pasta"]);

    insertChunks([
      {
        paperId: paper.id,
        content: "Self-attention allows models to relate tokens within a sequence.",
        embedding: near[0],
      },
      {
        paperId: paper.id,
        content: "Boil water and add salt for pasta dinner tonight.",
        embedding: far[0],
      },
    ]);

    const [queryEmbedding] = await embeddingProvider.embedDocuments([
      "How does attention work in transformers?",
    ]);
    const hits = searchChunksByVector(queryEmbedding, { paperId: paper.id, limit: 2 });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].content).toContain("attention");

    const hybrid = await retrieveChunksForPaper(paper.id, "attention");
    expect(hybrid.some((row) => row.content.includes("attention"))).toBe(true);
  } finally {
    deletePaperById(paper.id);
    closeSqliteDb();
  }
  });

  it("keeps retrieve-chunks and library-search free of postgres/pgvector imports", () => {
    const root = process.cwd();
    for (const relative of [
      "lib/chat/retrieve-chunks.ts",
      "lib/search/library-search.ts",
    ]) {
      const source = readFileSync(path.join(root, relative), "utf8");
      expect(source).not.toMatch(/@\/db|drizzle-orm|postgres|pgvector/i);
    }
  });
});