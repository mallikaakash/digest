import Database from "better-sqlite3";

import { ensureDataDir, getSqliteDbFilePath } from "@/lib/db/data-dir";

import {
  backfillChunkVectorsFromChunks,
  ensureChunkVectorTable,
} from "@/lib/chunks/vec-index";

import { loadSqliteVecExtension, resetSqliteVecExtensionState } from "./load-vec";
import { applySqliteMigrations } from "./migrate";

let database: Database.Database | null = null;
let openPath: string | null = null;

export function getSqliteDb(): Database.Database {
  ensureDataDir();
  const dbPath = getSqliteDbFilePath();
  if (database && openPath === dbPath) {
    return database;
  }
  if (database) {
    database.close();
    database = null;
    openPath = null;
  }

  database = new Database(dbPath);
  database.pragma("journal_mode = WAL");
  database.pragma("foreign_keys = ON");
  loadSqliteVecExtension(database);
  applySqliteMigrations(database);
  ensureChunkVectorTable(database);
  backfillChunkVectorsFromChunks(database);
  openPath = dbPath;
  return database;
}

export function closeSqliteDb(): void {
  if (database) {
    database.close();
    database = null;
    openPath = null;
    resetSqliteVecExtensionState();
  }
}