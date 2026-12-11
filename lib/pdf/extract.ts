import fs from "node:fs/promises";

import { extractText, getDocumentProxy } from "unpdf";

export type PdfPageText = {
  page: number;
  text: string;
};

export async function extractPdfPages(absolutePath: string): Promise<PdfPageText[]> {
  const bytes = await fs.readFile(absolutePath);
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { totalPages, text } = await extractText(pdf, { mergePages: false });

  if (Array.isArray(text)) {
    return text.map((pageText, index) => ({
      page: index + 1,
      text: pageText ?? "",
    }));
  }

  if (typeof text === "string" && totalPages <= 1) {
    return [{ page: 1, text }];
  }

  return Array.from({ length: totalPages }, (_, index) => ({
    page: index + 1,
    text: "",
  }));
}