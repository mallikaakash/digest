import fs from "node:fs/promises";

import { findPaperById } from "@/lib/papers/repository";
import { resolvePaperPdfAbsolutePath } from "@/lib/storage/papers";

export type PaperFileLookup =
  | { status: "ok"; absolutePath: string; title: string; ingestStatus: string }
  | { status: "not_found" }
  | { status: "no_file" };

export async function lookupPaperPdfFile(paperId: string): Promise<PaperFileLookup> {
  const paper = findPaperById(paperId);

  if (!paper) {
    return { status: "not_found" };
  }

  if (paper.ingestStatus !== "ready") {
    return { status: "no_file" };
  }

  const absolutePath = resolvePaperPdfAbsolutePath(paper.filePath, paper.id);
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