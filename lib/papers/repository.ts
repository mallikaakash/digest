import { randomUUID } from "node:crypto";

import { getSqliteDb } from "@/lib/db/sqlite/client";

import type { IngestStatus, PaperInsert, PaperRecord, PaperSource } from "./types";

type PaperRow = {
  id: string;
  source: PaperSource;
  source_url: string | null;
  arxiv_id: string | null;
  title: string;
  authors: string | null;
  abstract: string | null;
  file_path: string | null;
  ingest_status: IngestStatus;
  ingest_error: string | null;
  created_at: string;
  updated_at: string;
};

function mapRow(row: PaperRow): PaperRecord {
  return {
    id: row.id,
    source: row.source,
    sourceUrl: row.source_url,
    arxivId: row.arxiv_id,
    title: row.title,
    authors: row.authors,
    abstract: row.abstract,
    filePath: row.file_path,
    ingestStatus: row.ingest_status,
    ingestError: row.ingest_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function findPaperById(id: string): PaperRecord | null {
  const db = getSqliteDb();
  const row = db.prepare("SELECT * FROM papers WHERE id = ?").get(id) as PaperRow | undefined;
  return row ? mapRow(row) : null;
}

export function findPaperByArxivId(arxivId: string): PaperRecord | null {
  const db = getSqliteDb();
  const row = db.prepare("SELECT * FROM papers WHERE arxiv_id = ?").get(arxivId) as
    PaperRow | undefined;
  return row ? mapRow(row) : null;
}

export function insertPaper(values: PaperInsert): PaperRecord {
  const db = getSqliteDb();
  const id = randomUUID();
  const ingestStatus = values.ingestStatus ?? "pending";
  db.prepare(
    `INSERT INTO papers (
      id, source, arxiv_id, title, authors, abstract, file_path, ingest_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    values.source,
    values.arxivId ?? null,
    values.title,
    values.authors ?? null,
    values.abstract ?? null,
    values.filePath ?? null,
    ingestStatus,
  );
  const created = findPaperById(id);
  if (!created) {
    throw new Error("Failed to read paper after insert");
  }
  return created;
}

export function updatePaper(
  id: string,
  patch: Partial<{
    filePath: string | null;
    ingestStatus: IngestStatus;
    ingestError: string | null;
    title: string;
  }>,
): PaperRecord | null {
  const existing = findPaperById(id);
  if (!existing) {
    return null;
  }
  const db = getSqliteDb();
  const next = {
    filePath: patch.filePath !== undefined ? patch.filePath : existing.filePath,
    ingestStatus: patch.ingestStatus ?? existing.ingestStatus,
    ingestError: patch.ingestError !== undefined ? patch.ingestError : existing.ingestError,
    title: patch.title ?? existing.title,
  };
  db.prepare(
    `UPDATE papers SET
      file_path = ?,
      ingest_status = ?,
      ingest_error = ?,
      title = ?,
      updated_at = datetime('now')
    WHERE id = ?`,
  ).run(next.filePath, next.ingestStatus, next.ingestError, next.title, id);
  return findPaperById(id);
}

export function deletePaperById(id: string): void {
  const db = getSqliteDb();
  db.prepare("DELETE FROM papers WHERE id = ?").run(id);
}

export function listPapers(): PaperRecord[] {
  const db = getSqliteDb();
  const rows = db.prepare("SELECT * FROM papers ORDER BY updated_at DESC").all() as PaperRow[];
  return rows.map(mapRow);
}

export function paperExists(id: string): boolean {
  const db = getSqliteDb();
  const row = db.prepare("SELECT 1 AS ok FROM papers WHERE id = ?").get(id) as
    { ok: number } | undefined;
  return Boolean(row);
}

export function listPaperIds(): string[] {
  const db = getSqliteDb();
  const rows = db.prepare("SELECT id FROM papers").all() as Array<{ id: string }>;
  return rows.map((row) => row.id);
}

export function findPapersByIds(ids: string[]): PaperRecord[] {
  if (ids.length === 0) {
    return [];
  }
  const db = getSqliteDb();
  const placeholders = ids.map(() => "?").join(", ");
  const rows = db
    .prepare(`SELECT * FROM papers WHERE id IN (${placeholders})`)
    .all(...ids) as PaperRow[];
  return rows.map(mapRow);
}
