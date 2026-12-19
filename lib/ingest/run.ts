import { buildSource, current, saveSource } from "@/lib/indexing/source";
import { visualDrafts } from "./vision";
import { getDb } from "@/db";
import fs from "node:fs/promises";

import { deleteChunksForPaper, insertChunks } from "@/lib/chunks/repository";
import { EmbeddingProviderError, getEmbeddingProvider } from "@/lib/embeddings/provider";
import { chunkPageTexts, metadataFallbackChunks } from "@/lib/ingest/chunk";
import { extractPdfPages, locatePdfText } from "@/lib/pdf/extract";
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
    const previous = current(paperId)?.source;
    let source = previous;
    if (!source || (source.format === "pdf" && paper.filePath)) {
      const absolutePath = resolvePaperPdfAbsolutePath(paper.filePath, paperId);
      const bytes = await fs.readFile(absolutePath);
      const pages = await extractPdfPages(bytes);
      const gaps = pages
        .filter((p) => !p.text.trim())
        .map((p) => "No selectable text on page " + p.page);
      const drafts = chunkPageTexts(pages);
      const readable = drafts.length ? drafts : metadataFallbackChunks(paper);
      if (!drafts.length) gaps.push("Metadata only. No searchable pages.");
      source = buildSource(
        paperId,
        bytes,
        {
          format: "pdf",
          mime: "application/pdf",
          arxiv: paper.arxivId ? (paper.sourceUrl?.split("/pdf/")[1] ?? paper.arxivId) : undefined,
          url: paper.sourceUrl ?? (paper.arxivId ? "https://arxiv.org/pdf/" + paper.arxivId : null),
          gaps,
        },
        readable.map((d) => ({
          ...d,
          rect:
            d.page && pages[d.page - 1] ? locatePdfText(pages[d.page - 1], d.content) : undefined,
          location: "Page " + d.page,
        })),
      );
    }
    const active = source;
    const drafts = source.blocks;
    const embeddings = await embedInBatches(drafts.map((draft) => draft.content));
    if (embeddings.length !== drafts.length) {
      throw new Error("Embedding count mismatch");
    }

    getDb().transaction(() => {
      saveSource(paperId, active);
      const visuals = visualDrafts(paperId);
      deleteChunksForPaper(paperId);
      if (previous?.revision !== active.revision)
        getDb().prepare("DELETE FROM study_guides WHERE paper_id=?").run(paperId);
      insertChunks(
        drafts.map((draft, index) => ({
          paperId,
          id: draft.id,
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
