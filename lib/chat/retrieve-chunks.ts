import { searchChunksByKeyword, searchChunksByVector } from "@/lib/chunks/repository";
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

  const keywordRows = searchChunksByKeyword(query, { paperId, limit });
  for (const [index, row] of keywordRows.entries()) {
    scored.set(row.id, {
      id: row.id,
      paperId: row.paperId,
      content: row.content,
      page: row.page,
      section: row.section,
      score: 1.5 - index * 0.01,
    });
  }

  const provider = await getEmbeddingProvider();
  const [queryEmbedding] = await provider.embedDocuments([query]);
  const vectorRows = searchChunksByVector(queryEmbedding, { paperId, limit });

  for (const row of vectorRows) {
    const score = Math.max(0, 1 - (row.distance * row.distance) / 2);
    const existing = scored.get(row.id);
    if (!existing || score > existing.score) {
      scored.set(row.id, {
        id: row.id,
        paperId: row.paperId,
        content: row.content,
        page: row.page,
        section: row.section,
        score: existing ? Math.max(existing.score, score) : score,
      });
    }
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
  const combined: RetrievedChunk[] = [];
  for (const paperId of paperIds) {
    const rows = await retrieveChunksForPaper(paperId, query, perPaperLimit);
    combined.push(...rows);
  }
  return combined.slice(0, totalLimit);
}
