import { and, cosineDistance, eq, ilike, isNotNull } from "drizzle-orm";

import { getDb } from "@/db";
import { chunks } from "@/db/schema/chunks";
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
  const db = getDb();
  const scored = new Map<string, RetrievedChunk & { score: number }>();

  const keywordRows = await db
    .select({
      id: chunks.id,
      paperId: chunks.paperId,
      content: chunks.content,
      page: chunks.page,
      section: chunks.section,
    })
    .from(chunks)
    .where(and(eq(chunks.paperId, paperId), ilike(chunks.content, `%${query}%`)))
    .limit(limit);

  for (const [index, row] of keywordRows.entries()) {
    scored.set(row.id, { ...row, score: 1.5 - index * 0.01 });
  }

  const [queryEmbedding] = await getEmbeddingProvider().embedDocuments([query]);
  const distance = cosineDistance(chunks.embedding, queryEmbedding);
  const vectorRows = await db
    .select({
      id: chunks.id,
      paperId: chunks.paperId,
      content: chunks.content,
      page: chunks.page,
      section: chunks.section,
      distance,
    })
    .from(chunks)
    .where(and(eq(chunks.paperId, paperId), isNotNull(chunks.embedding)))
    .orderBy(distance)
    .limit(limit);

  for (const row of vectorRows) {
    const score = Math.max(0, 1 - Number(row.distance));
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