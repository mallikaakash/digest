import { randomUUID } from "node:crypto";

import { getSqliteDb } from "@/lib/db/sqlite/client";

import { CHUNK_EMBEDDING_DIMENSIONS } from "./constants";
import { decodeEmbedding, encodeEmbedding } from "./embedding-codec";
import { deleteChunkVectorsForPaper, insertChunkVector } from "./vec-index";

export type ChunkRecord = {
  id: string;
  paperId: string;
  content: string;
  section: string | null;
  page: number | null;
  embedding: number[] | null;
};

export type ChunkInsert = {
  id?: string;
  paperId: string;
  content: string;
  section?: string | null;
  page?: number | null;
  embedding?: number[] | null;
};

type ChunkRow = {
  id: string;
  paper_id: string;
  content: string;
  section: string | null;
  page: number | null;
  embedding: Buffer | null;
};

function mapRow(row: ChunkRow): ChunkRecord {
  return {
    id: row.id,
    paperId: row.paper_id,
    content: row.content,
    section: row.section,
    page: row.page,
    embedding: decodeEmbedding(row.embedding),
  };
}

function queryEmbeddingBuffer(queryEmbedding: number[]): Buffer {
  if (queryEmbedding.length !== CHUNK_EMBEDDING_DIMENSIONS) {
    throw new Error(`Query embedding must be length ${CHUNK_EMBEDDING_DIMENSIONS}`);
  }
  return Buffer.from(new Float32Array(queryEmbedding).buffer);
}

export function deleteChunksForPaper(paperId: string): void {
  const db = getSqliteDb();
  deleteChunkVectorsForPaper(db, paperId);
  db.prepare("DELETE FROM chunks WHERE paper_id = ?").run(paperId);
}

export function insertChunks(rows: ChunkInsert[]): ChunkRecord[] {
  if (rows.length === 0) {
    return [];
  }
  const db = getSqliteDb();
  const insert = db.prepare(
    `INSERT INTO chunks (id, paper_id, content, section, page, embedding)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const created: ChunkRecord[] = [];
  const runMany = db.transaction((items: ChunkInsert[]) => {
    for (const item of items) {
      const id = item.id ?? randomUUID();
      const embeddingBuffer = item.embedding ? encodeEmbedding(item.embedding) : null;
      insert.run(
        id,
        item.paperId,
        item.content,
        item.section ?? null,
        item.page ?? null,
        embeddingBuffer,
      );
      if (item.embedding) {
        insertChunkVector(db, id, item.paperId, item.embedding);
      }
      created.push({
        id,
        paperId: item.paperId,
        content: item.content,
        section: item.section ?? null,
        page: item.page ?? null,
        embedding: item.embedding ?? null,
      });
    }
  });
  runMany(rows);
  return created;
}

export function listChunksForPaper(paperId: string, limit?: number): ChunkRecord[] {
  const db = getSqliteDb();
  const sql =
    limit !== undefined
      ? "SELECT * FROM chunks WHERE paper_id = ? LIMIT ?"
      : "SELECT * FROM chunks WHERE paper_id = ?";
  const rows = (
    limit !== undefined ? db.prepare(sql).all(paperId, limit) : db.prepare(sql).all(paperId)
  ) as ChunkRow[];
  return rows.map(mapRow);
}

export function countChunksWithEmbeddings(): number {
  const db = getSqliteDb();
  const row = db.prepare("SELECT COUNT(*) AS count FROM chunk_vectors").get() as {
    count: number;
  };
  return Number(row.count);
}

export function searchChunksByKeyword(
  query: string,
  options?: { paperId?: string; limit?: number },
): ChunkRecord[] {
  const db = getSqliteDb();
  const limit = options?.limit ?? 40;
  const tokens = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])]
    .filter(
      (t) =>
        !/^(what|the|of|and|an|a|is|are|was|were|did|do|does|in|on|for|it|this|that|i|how|which|about|show|me|explain|can|you|to|from|with)$/.test(
          t,
        ),
    )
    .slice(0, 32);
  if (!tokens.length) return [];
  const expression = tokens.map((t) => '"' + t + '"').join(" OR ");
  const rows = db
    .prepare(
      `SELECT c.id,c.paper_id,c.content,c.page,c.section,NULL AS embedding
    FROM passages JOIN chunks c ON c.rowid=passages.rowid
    WHERE passages MATCH ? AND (? IS NULL OR c.paper_id=?)
    ORDER BY instr(lower(c.content),lower(?))>0 DESC, bm25(passages,1.0,1.5), c.rowid LIMIT ?`,
    )
    .all(
      expression,
      options?.paperId ?? null,
      options?.paperId ?? null,
      query,
      limit,
    ) as ChunkRow[];
  return rows.map(mapRow);
}

type VectorHit = {
  chunk_id: string;
  paper_id: string;
  distance: number;
};

function hydrateVectorHits(db: ReturnType<typeof getSqliteDb>, hits: VectorHit[]) {
  if (hits.length === 0) {
    return [] as Array<ChunkRecord & { distance: number }>;
  }
  const byId = new Map<string, VectorHit>();
  for (const hit of hits) {
    byId.set(hit.chunk_id, hit);
  }
  const placeholders = hits.map(() => "?").join(", ");
  const chunkRows = db
    .prepare(`SELECT * FROM chunks WHERE id IN (${placeholders})`)
    .all(...hits.map((hit) => hit.chunk_id)) as ChunkRow[];

  return chunkRows.map((row) => {
    const hit = byId.get(row.id);
    return {
      ...mapRow(row),
      distance: Number(hit?.distance ?? 1),
    };
  });
}

export function searchChunksByVector(
  queryEmbedding: number[],
  options?: { paperId?: string; limit?: number },
): Array<ChunkRecord & { distance: number }> {
  const db = getSqliteDb();
  const limit = options?.limit ?? 30;
  const queryBlob = queryEmbeddingBuffer(queryEmbedding);

  let hits: VectorHit[];
  if (options?.paperId) {
    hits = db
      .prepare(
        `SELECT chunk_id, paper_id, distance
         FROM chunk_vectors
         WHERE paper_id = ? AND embedding MATCH ? AND k = ?`,
      )
      .all(options.paperId, queryBlob, limit) as VectorHit[];
  } else {
    hits = db
      .prepare(
        `SELECT chunk_id, paper_id, distance
         FROM chunk_vectors
         WHERE embedding MATCH ? AND k = ?`,
      )
      .all(queryBlob, limit) as VectorHit[];
  }

  const hydrated = hydrateVectorHits(db, hits);
  hydrated.sort((left, right) => left.distance - right.distance);
  return hydrated;
}
export function listPageChunks(paperId: string, page: number): ChunkRecord[] {
  const rows = getSqliteDb()
    .prepare("SELECT * FROM chunks WHERE paper_id=? AND page=? ORDER BY rowid LIMIT 8")
    .all(paperId, page) as ChunkRow[];
  return rows.map(mapRow);
}
