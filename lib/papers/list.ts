import { desc } from "drizzle-orm";

import { getDb } from "@/db";
import { papers } from "@/db/schema/papers";

export type LibraryPaper = {
  id: string;
  title: string;
  arxivId: string | null;
  ingestStatus: "pending" | "processing" | "ready" | "failed";
  source: "arxiv" | "upload";
  updatedAt: Date;
};

export async function listPapersForLibrary(): Promise<LibraryPaper[]> {
  const db = getDb();
  return db
    .select({
      id: papers.id,
      title: papers.title,
      arxivId: papers.arxivId,
      ingestStatus: papers.ingestStatus,
      source: papers.source,
      updatedAt: papers.updatedAt,
    })
    .from(papers)
    .orderBy(desc(papers.updatedAt));
}