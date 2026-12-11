import fs from "node:fs/promises";
import path from "node:path";

import { eq } from "drizzle-orm";

import { getDb } from "@/db";
import { chunks } from "@/db/schema/chunks";
import { papers } from "@/db/schema/papers";
import { EmbeddingProviderError, getEmbeddingProvider } from "@/lib/embeddings/provider";
import { chunkPageTexts, metadataFallbackChunks } from "@/lib/ingest/chunk";
import { extractPdfPages } from "@/lib/pdf/extract";
import { paperPdfPath } from "@/lib/storage/papers";

const EMBED_BATCH_SIZE = 32;

export type IngestResult =
  | { status: "ready"; chunkCount: number }
  | { status: "failed"; error: string };

function resolvePdfAbsolutePath(filePath: string | null, paperId: string): string {
  if (filePath) {
    return path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), filePath);
  }
  return paperPdfPath(paperId);
}

async function embedInBatches(texts: string[]): Promise<number[][]> {
  const provider = getEmbeddingProvider();
  const embeddings: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBED_BATCH_SIZE);
    const batchEmbeddings = await provider.embedDocuments(batch);
    embeddings.push(...batchEmbeddings);
  }
  return embeddings;
}

export async function runPaperIngest(paperId: string): Promise<IngestResult> {
  const db = getDb();
  const [paper] = await db.select().from(papers).where(eq(papers.id, paperId)).limit(1);
  if (!paper) {
    return { status: "failed", error: "Paper not found" };
  }

  await db
    .update(papers)
    .set({ ingestStatus: "processing", ingestError: null, updatedAt: new Date() })
    .where(eq(papers.id, paperId));

  try {
    const absolutePath = resolvePdfAbsolutePath(paper.filePath, paperId);
    await fs.access(absolutePath);

    const pages = await extractPdfPages(absolutePath);
    let drafts = chunkPageTexts(pages);
    if (drafts.length === 0) {
      drafts = metadataFallbackChunks({
        title: paper.title,
        abstract: paper.abstract,
        authors: paper.authors,
      });
    }

    await db.delete(chunks).where(eq(chunks.paperId, paperId));

    const embeddings = await embedInBatches(drafts.map((draft) => draft.content));
    if (embeddings.length !== drafts.length) {
      throw new Error("Embedding count mismatch");
    }

    await db.insert(chunks).values(
      drafts.map((draft, index) => ({
        paperId,
        content: draft.content,
        section: draft.section,
        page: draft.page,
        embedding: embeddings[index],
      })),
    );

    await db
      .update(papers)
      .set({ ingestStatus: "ready", ingestError: null, updatedAt: new Date() })
      .where(eq(papers.id, paperId));

    return { status: "ready", chunkCount: drafts.length };
  } catch (err) {
    const message =
      err instanceof EmbeddingProviderError
        ? err.message
        : err instanceof Error
          ? err.message
          : "Unknown ingest error";

    await db
      .update(papers)
      .set({
        ingestStatus: "failed",
        ingestError: message,
        updatedAt: new Date(),
      })
      .where(eq(papers.id, paperId));

    return { status: "failed", error: message };
  }
}