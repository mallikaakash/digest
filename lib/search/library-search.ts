import {
  countChunksWithEmbeddings,
  searchChunksByKeyword,
  searchChunksByVector,
} from "@/lib/chunks/repository";
import { EmbeddingProviderError, getEmbeddingProvider } from "@/lib/embeddings/provider";

export type LibrarySearchResult = {
  paperId: string;
  snippet: string;
  score: number;
};

export function parseSearchQuery(raw: string | null): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function makeSnippet(content: string, query: string): string {
  const lower = content.toLowerCase();
  const needle = query.toLowerCase();
  const index = lower.indexOf(needle);
  if (index >= 0) {
    const start = Math.max(0, index - 40);
    const end = Math.min(content.length, index + needle.length + 80);
    const prefix = start > 0 ? "…" : "";
    const suffix = end < content.length ? "…" : "";
    return `${prefix}${content.slice(start, end)}${suffix}`;
  }
  return content.length > 160 ? `${content.slice(0, 157)}…` : content;
}

type RankedHit = {
  paperId: string;
  content: string;
  score: number;
};

function mergeHits(hits: RankedHit[]): LibrarySearchResult[] {
  const byPaper = new Map<string, RankedHit>();
  for (const hit of hits) {
    const current = byPaper.get(hit.paperId);
    if (!current || hit.score > current.score) {
      byPaper.set(hit.paperId, hit);
    }
  }

  return [...byPaper.values()]
    .sort((a, b) => b.score - a.score)
    .map((hit) => ({
      paperId: hit.paperId,
      snippet: hit.content,
      score: hit.score,
    }));
}

export async function searchLibrary(query: string): Promise<LibrarySearchResult[]> {
  if (countChunksWithEmbeddings() === 0) {
    return [];
  }

  const keywordRows = searchChunksByKeyword(query, { limit: 40 });
  const keywordHits: RankedHit[] = keywordRows.map((row, index) => ({
    paperId: row.paperId,
    content: makeSnippet(row.content, query),
    score: 1.2 - index * 0.001,
  }));

  let vectorHits: RankedHit[] = [];
  try {
    const provider = await getEmbeddingProvider();
    const [queryEmbedding] = await provider.embedDocuments([query]);
    const vectorRows = searchChunksByVector(queryEmbedding, { limit: 30 });
    vectorHits = vectorRows
      .filter((row) => row.distance < Math.SQRT2 - 0.001)
      .map((row) => ({
        paperId: row.paperId,
        content: makeSnippet(row.content, query),
        score: Math.max(0, 1 - (row.distance * row.distance) / 2),
      }));
  } catch (err) {
    if (!(err instanceof EmbeddingProviderError)) {
      throw err;
    }
  }

  return mergeHits([...keywordHits, ...vectorHits]).map(({ paperId, snippet, score }) => ({
    paperId,
    snippet,
    score,
  }));
}
