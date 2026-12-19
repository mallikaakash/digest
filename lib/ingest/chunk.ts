export type ChunkDraft = {
  content: string;
  page: number | null;
  section: string | null;
};

const TARGET_CHUNK_CHARS = 1_800;

export function chunkPageTexts(
  pages: Array<{ page: number; text: string; headings?: string[] }>,
): ChunkDraft[] {
  const drafts: ChunkDraft[] = [];

  let section: string | null = null;
  for (const page of pages) {
    const headings = new Set(page.headings);
    let buffer = "";
    function flush() {
      let text = buffer.trim();
      while (text.length > TARGET_CHUNK_CHARS) {
        const window = text.slice(0, TARGET_CHUNK_CHARS);
        const sentence = Math.max(
          window.lastIndexOf(". "),
          window.lastIndexOf("? "),
          window.lastIndexOf("! "),
        );
        const space = window.lastIndexOf(" ");
        const end = sentence >= 900 ? sentence + 1 : space >= 900 ? space : TARGET_CHUNK_CHARS;
        drafts.push({ content: text.slice(0, end), page: page.page, section });
        text = text.slice(end).trimStart();
      }
      if (text) drafts.push({ content: text, page: page.page, section });
      buffer = "";
    }
    for (const raw of page.text.split(/\r?\n/)) {
      const line = raw.replace(/\s+/g, " ").trim();
      if (!line) continue;
      if (
        headings.has(line) ||
        /^(abstract|introduction|background|related work|materials and methods|methods?|methodology|experiments?|evaluation|results(?: and discussion)?|discussion|limitations|conclusions?|future work|references|acknowledgements?|appendix(?: [A-Z])?)[:.]?$/i.test(
          line,
        ) ||
        /^\d{1,2}(?:\.\d+)*\.?\s+\p{Lu}[^.!?]{2,84}$/u.test(line)
      ) {
        flush();
        section = line;
      }
      if (/^(?:Fig(?:ure)?\.?|Table)\s+\d+/i.test(line)) flush();
      buffer += line + " ";
    }
    flush();
  }

  return drafts;
}

export function metadataFallbackChunks(input: {
  title: string;
  abstract?: string | null;
  authors?: string | null;
}): ChunkDraft[] {
  const body = [input.title, input.authors, input.abstract]
    .filter((value) => typeof value === "string" && value.trim())
    .join("\n\n")
    .trim();

  if (!body) {
    return [{ content: input.title || "Untitled paper", page: 1, section: "metadata" }];
  }

  return [{ content: body, page: 1, section: "metadata" }];
}
