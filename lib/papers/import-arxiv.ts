import { eq } from "drizzle-orm";

import { getDb } from "@/db";
import { papers } from "@/db/schema/papers";
import {
  ArxivClientError,
  downloadArxivPdf,
  fetchArxivMetadata,
} from "@/lib/arxiv/client";
import { isValidArxivId, normalizeArxivId } from "@/lib/arxiv/ids";
import {
  ensurePaperStorageDir,
  paperPdfPath,
  paperPdfRelativePath,
} from "@/lib/storage/papers";

export type ImportArxivResult =
  | { status: "created"; paperId: string }
  | { status: "existing"; paperId: string };

export type ImportArxivFailure = {
  httpStatus: number;
  code: string;
  message: string;
};

export function parseImportBody(body: unknown): string | null {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return null;
  }
  return normalizeArxivId((body as { arxivId?: unknown }).arxivId);
}

export async function importPaperByArxivId(
  body: unknown,
): Promise<ImportArxivResult | ImportArxivFailure> {
  const arxivId = parseImportBody(body);

  if (!arxivId || !isValidArxivId(arxivId)) {
    return {
      httpStatus: 400,
      code: "invalid_arxiv_id",
      message: "arxivId must be a valid arXiv identifier (e.g. 1706.03762)",
    };
  }

  const db = getDb();
  const existing = await db
    .select({ id: papers.id })
    .from(papers)
    .where(eq(papers.arxivId, arxivId))
    .limit(1);

  if (existing[0]) {
    return { status: "existing", paperId: existing[0].id };
  }

  let metadata;
  try {
    metadata = await fetchArxivMetadata(arxivId);
  } catch (err) {
    if (err instanceof ArxivClientError && err.code === "not_found") {
      return {
        httpStatus: 400,
        code: "invalid_arxiv_id",
        message: `No paper found on arXiv for id ${arxivId}`,
      };
    }
    return {
      httpStatus: 502,
      code: "arxiv_unavailable",
      message: "Failed to fetch metadata from arXiv",
    };
  }

  const [inserted] = await db
    .insert(papers)
    .values({
      source: "arxiv",
      arxivId,
      title: metadata.title,
      authors: metadata.authors,
      abstract: metadata.abstract,
      ingestStatus: "pending",
    })
    .returning({ id: papers.id });

  await ensurePaperStorageDir();
  const absolutePath = paperPdfPath(inserted.id);
  const relativePath = paperPdfRelativePath(inserted.id);

  try {
    await downloadArxivPdf(arxivId, absolutePath);
  } catch {
    await db.delete(papers).where(eq(papers.id, inserted.id));
    return {
      httpStatus: 502,
      code: "arxiv_pdf_failed",
      message: "Failed to download PDF from arXiv",
    };
  }

  await db
    .update(papers)
    .set({ filePath: relativePath, updatedAt: new Date() })
    .where(eq(papers.id, inserted.id));

  return { status: "created", paperId: inserted.id };
}