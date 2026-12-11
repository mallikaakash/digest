import { getSqliteDb } from "./client";

export type SqliteHealth = {
  ok: boolean;
  error?: string;
};

export function checkSqliteHealth(): SqliteHealth {
  try {
    const db = getSqliteDb();
    db.prepare("SELECT 1 AS ok").get();
    const vecTable = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'chunk_vectors'",
      )
      .get() as { name: string } | undefined;
    if (!vecTable) {
      return { ok: false, error: "chunk_vectors vec0 table is missing" };
    }
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown SQLite error";
    return { ok: false, error: message };
  }
}