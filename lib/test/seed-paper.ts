import fs from "node:fs/promises";

import { POST as ingestPost } from "@/app/api/v1/papers/[id]/ingest/route";
import { deletePaperById, insertPaper, updatePaper } from "@/lib/papers/repository";
import {
  ensurePaperStorageDir,
  paperPdfPath,
  paperPdfRelativePath,
} from "@/lib/storage/papers";

export async function seedPaperWithFixturePdf(
  title: string,
  fixturePdfPath: string,
): Promise<string> {
  const paper = insertPaper({
    source: "upload",
    title,
    ingestStatus: "pending",
  });
  await ensurePaperStorageDir();
  await fs.copyFile(fixturePdfPath, paperPdfPath(paper.id));
  updatePaper(paper.id, { filePath: paperPdfRelativePath(paper.id) });
  return paper.id;
}

export async function seedReadyPaperFromFixture(
  title: string,
  fixturePdfPath: string,
): Promise<string> {
  const paperId = await seedPaperWithFixturePdf(title, fixturePdfPath);
  const response = await ingestPost(new Request("http://localhost"), {
    params: Promise.resolve({ id: paperId }),
  });
  if (!response.ok) {
    throw new Error(`Ingest failed with status ${response.status}`);
  }
  return paperId;
}

export async function cleanupPaperArtifacts(paperId: string): Promise<void> {
  deletePaperById(paperId);
  await fs.unlink(paperPdfPath(paperId)).catch(() => undefined);
}