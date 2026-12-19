import { readFile } from "node:fs/promises";
import { getDocumentProxy, renderPageAsImage } from "unpdf";
import { lookupPaperPdfFile } from "@/lib/papers/file-path";
import { current, hash } from "./source";

// The caller supplies an indexed block ID, never a page, filename or URL.
export async function evidenceClip(paperId: string, blockId: string) {
  const source = current(paperId)?.source;
  const block = source?.blocks.find((b) => b.id === blockId);
  if (source?.format !== "pdf" || !block?.page || !block.rect)
    throw Error("No verified PDF location");
  const file = await lookupPaperPdfFile(paperId);
  if (file.status !== "ok") throw Error("No PDF");
  const bytes = await readFile(file.absolutePath);
  if (hash(bytes) !== source.hash) throw Error("PDF changed");
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  try {
    const sheet = await pdf.getPage(block.page);
    const { width, height } = sheet.getViewport({ scale: 1 });
    const scale = 1800 / Math.max(width, height);
    if (!Number.isFinite(scale) || scale <= 0) throw Error("Invalid dimensions");
    const canvas = await import("@napi-rs/canvas");
    const png = await renderPageAsImage(pdf, block.page, {
      scale,
      format: "png",
      canvasImport: async () => canvas,
    });
    const image = await canvas.loadImage(Buffer.from(png));
    const [left, top, right, bottom] = block.rect;
    // Include space above figure captions or below table captions for visual context.
    const x = Math.max(0, Math.floor((left - 0.04) * image.width));
    const y = Math.max(
      0,
      Math.floor((top - (block.kind === "figure" ? 0.42 : 0.035)) * image.height),
    );
    const w = Math.min(image.width, Math.ceil((right + 0.04) * image.width)) - x;
    const h =
      Math.min(
        image.height,
        Math.ceil((bottom + (block.kind === "table" ? 0.42 : 0.035)) * image.height),
      ) - y;
    if (w <= 0 || h <= 0) throw Error("Empty position");
    const clip = canvas.createCanvas(w, h);
    clip.getContext("2d").drawImage(image, -x, -y);
    const output = clip.toBuffer("image/png");
    return {
      png: output.toString("base64"),
      hash: hash(output),
      page: block.page,
      rect: [x / image.width, y / image.height, w / image.width, h / image.height],
    };
  } finally {
    await pdf.loadingTask.destroy();
  }
}
