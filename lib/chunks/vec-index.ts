import type Database from "better-sqlite3";

import { CHUNK_EMBEDDING_DIMENSIONS } from "@/lib/chunks/constants";
import { encodeEmbedding } from "@/lib/chunks/embedding-codec";

export function ensureChunkVectorTable(db: Database.Database): void {
  db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS chunk_vectors USING vec0(
      embedding float[1536],
      paper_id TEXT,
      +chunk_id TEXT
    );
  `);
}

export function backfillChunkVectorsFromChunks(db: Database.Database): void {
  ensureChunkVectorTable(db);
  const { count } = db.prepare("SELECT COUNT(*) AS count FROM chunk_vectors").get() as {
    count: number;
  };
  if (Number(count) > 0) {
    return;
  }

  const rows = db
    .prepare("SELECT id, paper_id, embedding FROM chunks WHERE embedding IS NOT NULL")
    .all() as Array<{ id: string; paper_id: string; embedding: Buffer }>;

  if (rows.length === 0) {
    return;
  }

  const insert = db.prepare(
    "INSERT INTO chunk_vectors (chunk_id, paper_id, embedding) VALUES (?, ?, ?)",
  );
  const run = db.transaction((items: typeof rows) => {
    for (const row of items) {
      const floats = new Float32Array(
        row.embedding.buffer,
        row.embedding.byteOffset,
        row.embedding.length / 4,
      );
      if (floats.length !== CHUNK_EMBEDDING_DIMENSIONS) {
        continue;
      }
      insert.run(row.id, row.paper_id, Buffer.from(floats.buffer));
    }
  });
  run(rows);
}

export function insertChunkVector(
  db: Database.Database,
  chunkId: string,
  paperId: string,
  embedding: number[],
): void {
  db.prepare(
    "INSERT INTO chunk_vectors (chunk_id, paper_id, embedding) VALUES (?, ?, ?)",
  ).run(chunkId, paperId, encodeEmbedding(embedding));
}

export function deleteChunkVectorsForPaper(db: Database.Database, paperId: string): void {
  db.prepare("DELETE FROM chunk_vectors WHERE paper_id = ?").run(paperId);
}