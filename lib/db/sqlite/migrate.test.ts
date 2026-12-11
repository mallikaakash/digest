import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";

import { closeSqliteDb } from "./client";
import { applySqliteMigrations, listSqliteMigrationFiles } from "./migrate";

const previousDataDir = process.env.DIGEST_DATA_DIR;

function tempDataDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "digest-sqlite-"));
}

afterEach(() => {
  closeSqliteDb();
  if (previousDataDir === undefined) {
    delete process.env.DIGEST_DATA_DIR;
  } else {
    process.env.DIGEST_DATA_DIR = previousDataDir;
  }
});

describe("SQLite migrations", () => {
  it("applies migrations idempotently and creates data dir on first open", () => {
    const dir = tempDataDir();
    expect(fs.existsSync(dir)).toBe(true);
    process.env.DIGEST_DATA_DIR = dir;

    const dbPath = path.join(dir, "digest.db");
    const db = new Database(dbPath);

    const files = listSqliteMigrationFiles();
    expect(files.length).toBeGreaterThan(0);

    applySqliteMigrations(db);
    const afterFirst = db.prepare("SELECT id FROM schema_migrations ORDER BY id").all() as Array<{
      id: string;
    }>;
    expect(afterFirst.map((row) => row.id)).toEqual(files);

    applySqliteMigrations(db);
    const afterSecond = db.prepare("SELECT id FROM schema_migrations ORDER BY id").all() as Array<{
      id: string;
    }>;
    expect(afterSecond).toEqual(afterFirst);

    db.close();
    expect(fs.existsSync(dbPath)).toBe(true);
  });
});