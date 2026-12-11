import fs from "node:fs/promises";

import { eq } from "drizzle-orm";

import { getDb } from "@/db";
import { papers } from "@/db/schema/papers";
import {
  ensurePaperStorageDir,
  paperPdfPath,
  paperPdfRelativePath,
} from "@/lib/storage/papers";

export const DEFAULT_MAX_PAPER_UPLOAD_BYTES = 32 * 1024 * 1024;

export function getMaxPaperUploadBytes(): number {
  const fromEnv = process.env.PAPER_UPLOAD_MAX_BYTES;
  if (!fromEnv) {
    return DEFAULT_MAX_PAPER_UPLOAD_BYTES;
  }
  const parsed = Number(fromEnv);
  if (!Number.isFinite(parsed) || parsed < 1024) {
    return DEFAULT_MAX_PAPER_UPLOAD_BYTES;
  }
  return parsed;
}

export type UploadPdfResult = { paperId: string };

export type UploadPdfFailure = {
  httpStatus: number;
  code: string;
  message: string;
};

function isPdfBytes(buffer: Buffer): boolean {
  return buffer.length >= 5 && buffer.subarray(0, 5).toString("utf8").startsWith("%PDF");
}

function titleFromFilename(filename: string): string {
  const base = filename.replace(/\.pdf$/i, "").trim();
  return base || "Untitled paper";
}

export async function importPaperFromUpload(
  formData: FormData,
  options?: { maxBytes?: number },
): Promise<UploadPdfResult | UploadPdfFailure> {
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return {
      httpStatus: 400,
      code: "missing_file",
      message: 'Multipart field "file" with a PDF is required',
    };
  }

  const maxBytes = options?.maxBytes ?? getMaxPaperUploadBytes();
  if (file.size > maxBytes) {
    return {
      httpStatus: 413,
      code: "file_too_large",
      message: `PDF exceeds maximum upload size of ${maxBytes} bytes`,
    };
  }

  const titleField = formData.get("title");
  const title =
    typeof titleField === "string" && titleField.trim()
      ? titleField.trim()
      : titleFromFilename(file.name);

  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length === 0) {
    return {
      httpStatus: 400,
      code: "invalid_pdf",
      message: "Uploaded file is empty",
    };
  }

  if (bytes.length > maxBytes) {
    return {
      httpStatus: 413,
      code: "file_too_large",
      message: `PDF exceeds maximum upload size of ${maxBytes} bytes`,
    };
  }

  const mimeOk =
    file.type === "application/pdf" || file.type === "application/octet-stream" || file.type === "";
  if (!mimeOk || !isPdfBytes(bytes)) {
    return {
      httpStatus: 400,
      code: "invalid_pdf",
      message: "Upload must be a PDF file",
    };
  }

  const db = getDb();
  const [inserted] = await db
    .insert(papers)
    .values({
      source: "upload",
      title,
      ingestStatus: "pending",
    })
    .returning({ id: papers.id, source: papers.source, filePath: papers.filePath });

  await ensurePaperStorageDir();
  const absolutePath = paperPdfPath(inserted.id);
  const relativePath = paperPdfRelativePath(inserted.id);

  try {
    await fs.writeFile(absolutePath, bytes);
  } catch {
    await db.delete(papers).where(eq(papers.id, inserted.id));
    return {
      httpStatus: 500,
      code: "storage_failed",
      message: "Failed to store uploaded PDF",
    };
  }

  await db
    .update(papers)
    .set({ filePath: relativePath, updatedAt: new Date() })
    .where(eq(papers.id, inserted.id));

  return { paperId: inserted.id };
}