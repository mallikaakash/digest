import fs from "node:fs/promises";
import path from "node:path";

import { ensureDataDir, getDataDir } from "@/lib/db/data-dir";

export function papersStorageDir(): string {
  return path.join(getDataDir(), "papers");
}

export async function ensurePaperStorageDir(): Promise<void> {
  await fs.mkdir(papersStorageDir(), { recursive: true });
  ensureDataDir();
}

export function paperPdfPath(paperId: string): string {
  return path.join(papersStorageDir(), `${paperId}.pdf`);
}

/** Relative path stored on paper rows (resolved via getDataDir()). */
export function paperPdfRelativePath(paperId: string): string {
  return path.join("papers", `${paperId}.pdf`);
}

export function resolvePaperPdfAbsolutePath(filePath: string | null, paperId: string): string {
  if (filePath) {
    if (path.isAbsolute(filePath)) {
      return filePath;
    }
    return path.join(getDataDir(), filePath);
  }
  return paperPdfPath(paperId);
}