import fs from "node:fs/promises";
import { extractTextItems } from "unpdf";
export type PdfPageText = { page: number; text: string; headings?: string[] };
export async function extractPdfPages(absolutePath: string): Promise<PdfPageText[]> {
  const { items } = await extractTextItems(new Uint8Array(await fs.readFile(absolutePath)));
  // Estimate the body size by character count so large display headings do not dominate.
  const sizes = new Map<number, number>();
  for (const page of items)
    for (const item of page) {
      const size = Math.round(item.fontSize);
      sizes.set(size, (sizes.get(size) ?? 0) + item.str.trim().length);
    }
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 12;
  return items.map((page, index) => {
    const headings: string[] = [];
    let text = "",
      line = "",
      large = 0;
    for (const item of page) {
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
        text += line + "\n";
        line = "";
        large = 0;
      }
    }
    return { page: index + 1, text, headings };
  });
}
