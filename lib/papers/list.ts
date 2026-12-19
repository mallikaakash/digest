import { listPapers } from "@/lib/papers/repository";

export type LibraryPaper = {
  id: string;
  title: string;
  sourceUrl?: string | null;
  arxivId: string | null;
  ingestStatus: "pending" | "processing" | "ready" | "failed";
  source: "arxiv" | "upload";
  updatedAt: Date;
};

export async function listPapersForLibrary(): Promise<LibraryPaper[]> {
  return listPapers().map((paper) => ({
    id: paper.id,
    title: paper.title,
    sourceUrl: paper.sourceUrl,
    arxivId: paper.arxivId,
    ingestStatus: paper.ingestStatus,
    source: paper.source,
    updatedAt: new Date(paper.updatedAt.replace(" ", "T") + "Z"),
  }));
}
