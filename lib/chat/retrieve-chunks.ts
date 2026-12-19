import {
  listChunksForPaper,
  searchChunksByKeyword,
  searchChunksByVector,
} from "@/lib/chunks/repository";
import { getEmbeddingProvider } from "@/lib/embeddings/provider";

export type RetrievedChunk = {
  id: string;
  paperId: string;
  content: string;
  page: number | null;
  section: string | null;
};

export async function retrieveChunksForPaper(
  paperId: string,
  query: string,
  limit = 6,
): Promise<RetrievedChunk[]> {
  const scored = new Map<string, RetrievedChunk & { score: number }>();

  const keywords = searchChunksByKeyword(query, { paperId, limit: limit * 3 });
  const exact = query.match(/\b(fig(?:ure)?|table|eq(?:uation)?)\.?\s*\(?(\d+)\b/i);
  const label = exact?.[1].toLowerCase();
  const kind = label?.startsWith("f")
    ? "fig(?:ure)?"
    : label?.startsWith("e")
      ? "eq(?:uation)?"
      : "table";
  const ref = exact ? new RegExp("\\b" + kind + "\\.?\\s*\\(?" + exact[2] + "\\b", "i") : null;
  for (const [i, row] of keywords.entries()) {
    const match = ref?.test(row.content);
    const rank = match
      ? row.section?.startsWith("Visual evidence")
        ? 4
        : 3
      : row.content.toLowerCase().includes(query.toLowerCase())
        ? 2
        : 1;
    scored.set(row.id, { ...row, score: rank / (1 + i / 12) });
  }
  const provider = await getEmbeddingProvider();
  if (!provider.lexicalOnly) {
    const [vector] = await provider.embedDocuments([query]);
    for (const [i, row] of searchChunksByVector(vector, { paperId, limit }).entries()) {
      const previous = scored.get(row.id)?.score ?? 0;
      const similarity = Math.max(0, 1 - (row.distance * row.distance) / 2);
      if (similarity > 0)
        scored.set(row.id, { ...row, score: previous + similarity / (1 + i / 12) });
    }
  }
  // Broad questions may share no vocabulary with the paper.
  if (
    !scored.size &&
    /\b(summar\w*|findings?|contributions?|overview|paper|results?|compare|about|main|claim|explain)\b/i.test(
      query,
    )
  ) {
    for (const row of listChunksForPaper(paperId, limit)) scored.set(row.id, { ...row, score: 0 });
  }
  return [...scored.values()]
    .sort((left, right) => right.score - left.score)
    .slice(0, limit)
    .map((row) => ({
      id: row.id,
      paperId: row.paperId,
      content: row.content,
      page: row.page,
      section: row.section,
    }));
}

export async function retrieveChunksForPapers(
  paperIds: string[],
  query: string,
  perPaperLimit = 4,
  totalLimit = 10,
): Promise<RetrievedChunk[]> {
  const groups: RetrievedChunk[][] = [];
  for (const paperId of paperIds) {
    const rows = await retrieveChunksForPaper(paperId, query, perPaperLimit);
    groups.push(rows);
  }
  return Array.from({ length: perPaperLimit }, (_, i) =>
    groups.flatMap((rows) => rows.slice(i, i + 1)),
  )
    .flat()
    .slice(0, totalLimit);
}
