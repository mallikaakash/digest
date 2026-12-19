import fs from "node:fs/promises";
import { extractTextItems, getDocumentProxy } from "unpdf";
type Line = { text: string; rect: number[] };
export type PdfPageText = { lines: Line[]; page: number; text: string; headings?: string[] };
export async function extractPdfPages(absolutePath: string | Buffer): Promise<PdfPageText[]> {
  const pdf = await getDocumentProxy(
    new Uint8Array(
      typeof absolutePath === "string" ? await fs.readFile(absolutePath) : absolutePath,
    ),
  );
  try {
    const { items } = await extractTextItems(pdf);
    // Estimate the body size by character count so large display headings do not dominate.
    const sizes = new Map<number, number>();
    for (const page of items)
      for (const item of page) {
        const size = Math.round(item.fontSize);
        sizes.set(size, (sizes.get(size) ?? 0) + item.str.trim().length);
      }
    const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 12;
    return await Promise.all(
      items.map(async (page, index) => {
        const viewport = (await pdf.getPage(index + 1)).getViewport({ scale: 1 });
        const [a, b, c, d, e, f] = viewport.transform;
        const point = (x: number, y: number) => [a * x + c * y + e, b * x + d * y + f];
        const lines: Line[] = [];
        let rect = [1, 1, 0, 0];
        const headings: string[] = [];
        let text = "",
          line = "",
          large = 0;
        for (const item of page) {
          if (item.str.trim()) {
            const [x, y] = point(item.x, item.y - item.fontSize * 0.22),
              [r, b] = point(item.x + item.width, item.y + item.fontSize);
            rect = [
              Math.min(rect[0], x / viewport.width, r / viewport.width),
              Math.min(rect[1], y / viewport.height, b / viewport.height),
              Math.max(rect[2], x / viewport.width, r / viewport.width),
              Math.max(rect[3], y / viewport.height, b / viewport.height),
            ].map((v) => Number(Math.max(0, Math.min(v, 1)).toFixed(5)));
          }
          line += item.str;
          if (item.fontSize >= body * 1.14) large += item.str.trim().length;
          if (item.hasEOL || item === page.at(-1)) {
            const label = line.replace(/\s+/g, " ").trim();
            if (
              label.length >= 3 &&
              label.length <= 68 &&
              !/^(arxiv:|doi:|https?:|<)|(?:Layer\d+|\b(?:of|to|or|and|the))$/i.test(label) &&
              large >= label.length * 0.7 &&
              /\p{L}/u.test(label) &&
              !/[.!]$/.test(label)
            )
              headings.push(label);
            if (label) lines.push({ text: label, rect });
            rect = [1, 1, 0, 0];
            line = "";
            large = 0;
          }
        }
        // Reorder interleaved columns only when a clear, sustained gutter separates them.
        const left = lines.filter((l) => l.rect[2] <= 0.5),
          right = lines.filter((l) => l.rect[0] >= 0.5);
        if (
          left.length > 8 &&
          right.length > 8 &&
          left.length + right.length >= lines.length * 0.9
        ) {
          const top = Math.max(left[0].rect[1], right[0].rect[1]);
          const wide = lines.filter((l) => l.rect[0] < 0.5 && l.rect[2] > 0.5);
          if (wide.every((l) => l.rect[1] < top || l.rect[1] > 0.93)) {
            lines.splice(
              0,
              lines.length,
              ...wide.filter((l) => l.rect[1] < top),
              ...left,
              ...right,
              ...wide.filter((l) => l.rect[1] >= top),
            );
          }
        }
        text = lines.map((l) => l.text).join("\n");
        return { page: index + 1, text, headings, lines };
      }),
    );
  } finally {
    await pdf.loadingTask.destroy();
  }
}

export function locatePdfText(page: PdfPageText, content: string) {
  const flat = page.lines.map((l) => l.text).join(" ");
  const start = flat.indexOf(content);
  if (start < 0 || start !== flat.lastIndexOf(content)) return;
  let offset = 0;
  const hits = page.lines.filter((l) => {
    const from = offset;
    offset += l.text.length + 1;
    return offset > start && from < start + content.length;
  });
  if (hits.length)
    return hits.reduce(
      (r, l) => r.map((v, i) => (i < 2 ? Math.min(v, l.rect[i]) : Math.max(v, l.rect[i]))),
      [1, 1, 0, 0],
    );
}
