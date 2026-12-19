import { visualDrafts } from "./vision";
import { getDb } from "@/db";
import fs from "node:fs/promises";

import { deleteChunksForPaper, insertChunks } from "@/lib/chunks/repository";
import { EmbeddingProviderError, getEmbeddingProvider } from "@/lib/embeddings/provider";
import { chunkPageTexts, metadataFallbackChunks } from "@/lib/ingest/chunk";
import { extractPdfPages } from "@/lib/pdf/extract";
import { findPaperById, updatePaper } from "@/lib/papers/repository";
import { resolvePaperPdfAbsolutePath } from "@/lib/storage/papers";

const EMBED_BATCH_SIZE = 32;

export type IngestResult =
  { status: "ready"; chunkCount: number } | { status: "failed"; error: string };

async function embedInBatches(texts: string[]): Promise<(number[] | null)[]> {
  const provider = await getEmbeddingProvider();
  if (provider.lexicalOnly) return texts.map(() => null);
  const embeddings: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBED_BATCH_SIZE);
    const batchEmbeddings = await provider.embedDocuments(batch);
    embeddings.push(...batchEmbeddings);
  }
  return embeddings;
}

export async function runPaperIngest(paperId: string): Promise<IngestResult> {
  const paper = findPaperById(paperId);
  if (!paper) {
    return { status: "failed", error: "Paper not found" };
  }

  updatePaper(paperId, { ingestStatus: "processing", ingestError: null });

  try {
    const absolutePath = resolvePaperPdfAbsolutePath(paper.filePath, paperId);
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

    const embeddings = await embedInBatches(drafts.map((draft) => draft.content));
    if (embeddings.length !== drafts.length) {
      throw new Error("Embedding count mismatch");
    }

    getDb().transaction(() => {
      const visuals = visualDrafts(paperId);
      deleteChunksForPaper(paperId);
      getDb().prepare("DELETE FROM study_guides WHERE paper_id=?").run(paperId);
      insertChunks(
        drafts.map((draft, index) => ({
          paperId,
          content: draft.content,
          section: draft.section,
          page: draft.page,
          embedding: embeddings[index],
        })),
      );

      insertChunks(visuals.map((v) => ({ ...v, paperId })));
      updatePaper(paperId, { ingestStatus: "ready", ingestError: null });
    })();
    return { status: "ready", chunkCount: drafts.length };
  } catch (err) {
    const message =
      err instanceof EmbeddingProviderError
        ? err.message
        : err instanceof Error
          ? err.message
          : "Unknown ingest error";

    updatePaper(paperId, {
      ingestStatus: paper.ingestStatus === "ready" ? "ready" : "failed",
      ingestError: message,
    });

    return { status: "failed", error: message };
  }
}
