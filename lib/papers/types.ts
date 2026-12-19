export type PaperSource = "arxiv" | "upload";

export type IngestStatus = "pending" | "processing" | "ready" | "failed";

export type PaperRecord = {
  sourceUrl?: string | null;
  id: string;
  source: PaperSource;
  arxivId: string | null;
  title: string;
  authors: string | null;
  abstract: string | null;
  filePath: string | null;
  ingestStatus: IngestStatus;
  ingestError: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PaperInsert = {
  source: PaperSource;
  arxivId?: string | null;
  title: string;
  authors?: string | null;
  abstract?: string | null;
  filePath?: string | null;
  ingestStatus?: IngestStatus;
};
