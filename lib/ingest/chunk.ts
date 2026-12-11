export type ChunkDraft = {
  content: string;
  page: number | null;
  section: string | null;
};

const TARGET_CHUNK_CHARS = 3_200;

export function chunkPageTexts(pages: Array<{ page: number; text: string }>): ChunkDraft[] {
  const drafts: ChunkDraft[] = [];

  for (const page of pages) {
    const normalized = page.text.replace(/\s+/g, " ").trim();
    if (!normalized) {
      continue;
    }

    for (let offset = 0; offset < normalized.length; offset += TARGET_CHUNK_CHARS) {
      drafts.push({
        content: normalized.slice(offset, offset + TARGET_CHUNK_CHARS),
        page: page.page,
        section: null,
      });
    }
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