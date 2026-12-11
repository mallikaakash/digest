import fs from "node:fs/promises";
import path from "node:path";

const STORAGE_DIR = path.join(process.cwd(), "storage", "papers");

export async function ensurePaperStorageDir(): Promise<void> {
  await fs.mkdir(STORAGE_DIR, { recursive: true });
}

export function paperPdfPath(paperId: string): string {
  return path.join(STORAGE_DIR, `${paperId}.pdf`);
}

export function paperPdfRelativePath(paperId: string): string {
  return path.join("storage", "papers", `${paperId}.pdf`);
}