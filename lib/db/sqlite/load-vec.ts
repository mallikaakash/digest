import type Database from "better-sqlite3";
import * as sqliteVec from "sqlite-vec";

let extensionLoaded = false;

export function loadSqliteVecExtension(db: Database.Database): void {
  if (extensionLoaded) {
    return;
  }
  sqliteVec.load(db);
  extensionLoaded = true;
}

/** Reset after closeSqliteDb in tests (new connection must reload extension). */
export function resetSqliteVecExtensionState(): void {
  extensionLoaded = false;
}