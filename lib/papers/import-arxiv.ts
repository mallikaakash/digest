import { bounded } from "@/lib/arxiv/client";
import { parseTex, unpack } from "@/lib/indexing/tex";
import { buildSource, saveSource } from "@/lib/indexing/source";
import { ArxivClientError, downloadArxivPdf, fetchArxivMetadata } from "@/lib/arxiv/client";
import { isValidArxivId, normalizeArxivId } from "@/lib/arxiv/ids";
import {
  deletePaperById,
  findPaperByArxivId,
  insertPaper,
  updatePaper,
} from "@/lib/papers/repository";
import { ensurePaperStorageDir, paperPdfPath, paperPdfRelativePath } from "@/lib/storage/papers";

export type ImportArxivResult =
  { status: "created"; paperId: string } | { status: "existing"; paperId: string };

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

  const existing = findPaperByArxivId(arxivId);
  if (existing) {
    return { status: "existing", paperId: existing.id };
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

  const inserted = insertPaper({
    source: "arxiv",
    arxivId,
    title: metadata.title,
    authors: metadata.authors,
    abstract: metadata.abstract,
    ingestStatus: "pending",
  });

  const pinned = metadata.revision;
  for (const format of ["tex", "html"] as const) {
    const url = "https://arxiv.org/" + (format === "tex" ? "src/" : "html/") + pinned;
    try {
      const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(35000) });
      const bytes = await bounded(res, format === "tex" ? 32 * 1024 * 1024 : 4000000);
      const parsed =
        format === "tex"
          ? parseTex(unpack(bytes))
          : await (async () => {
              const { articleText } = await import("./web");
              const html = bytes.toString();
              if (!html.includes(pinned) || !/<article[\s>]/i.test(html))
                throw Error("Unexpected HTML");
              return { ...(await articleText(html, new URL(url))), gaps: [] };
            })();
      saveSource(
        inserted.id,
        buildSource(
          inserted.id,
          bytes,
          {
            format,
            url,
            requested: "https://arxiv.org/abs/" + arxivId,
            arxiv: pinned,
            mime: res.headers.get("content-type") || undefined,
            gaps: parsed.gaps,
          },
          parsed.drafts,
        ),
        bytes,
      );
      return { status: "created", paperId: inserted.id };
    } catch {
      continue;
    }
  }
  await ensurePaperStorageDir();
  const absolutePath = paperPdfPath(inserted.id);
  const relativePath = paperPdfRelativePath(inserted.id);

  try {
    await downloadArxivPdf(pinned, absolutePath);
  } catch {
    deletePaperById(inserted.id);
    return {
      httpStatus: 502,
      code: "arxiv_pdf_failed",
      message: "No readable TeX, HTML or PDF was available for this revision.",
    };
  }

  updatePaper(inserted.id, { filePath: relativePath });
  const { getDb } = await import("@/db");
  getDb()
    .prepare("UPDATE papers SET source_url=? WHERE id=?")
    .run("https://arxiv.org/pdf/" + pinned, inserted.id);

  return { status: "created", paperId: inserted.id };
}
