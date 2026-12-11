import fs from "node:fs/promises";
import path from "node:path";

import { eq } from "drizzle-orm";

import { getDb } from "@/db";
import { papers } from "@/db/schema/papers";
import { paperPdfPath } from "@/lib/storage/papers";

export type PaperFileLookup =
  | { status: "ok"; absolutePath: string; title: string; ingestStatus: string }
  | { status: "not_found" }
  | { status: "no_file" };

export function resolveStoredPdfPath(filePath: string | null, paperId: string): string {
  if (filePath) {
    return path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), filePath);
  }
  return paperPdfPath(paperId);
}

export async function lookupPaperPdfFile(paperId: string): Promise<PaperFileLookup> {
  const db = getDb();
  const [paper] = await db
    .select({
      id: papers.id,
      title: papers.title,
      filePath: papers.filePath,
      ingestStatus: papers.ingestStatus,
    })
    .from(papers)
    .where(eq(papers.id, paperId))
    .limit(1);

  if (!paper) {
    return { status: "not_found" };
  }

  if (paper.ingestStatus !== "ready") {
    return { status: "no_file" };
  }

  const absolutePath = resolveStoredPdfPath(paper.filePath, paper.id);
  try {
    await fs.access(absolutePath);
  } catch {
    return { status: "no_file" };
  }

  return {
    status: "ok",
    absolutePath,
    title: paper.title,
    ingestStatus: paper.ingestStatus,
  };
}