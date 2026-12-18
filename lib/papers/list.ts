import { listPapers } from "@/lib/papers/repository";

export type LibraryPaper = {
  id: string;
  title: string;
  arxivId: string | null;
  ingestStatus: "pending" | "processing" | "ready" | "failed";
  source: "arxiv" | "upload";
  updatedAt: Date;
};

export async function listPapersForLibrary(): Promise<LibraryPaper[]> {
  return listPapers().map((paper) => ({
    id: paper.id,
    title: paper.title,
    arxivId: paper.arxivId,
    ingestStatus: paper.ingestStatus,
    source: paper.source,
    updatedAt: new Date(paper.updatedAt.replace(" ", "T") + "Z"),
  }));
}
