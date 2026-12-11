import fs from "node:fs";
import path from "node:path";

import type Database from "better-sqlite3";

export function sqliteMigrationsDir(): string {
  return path.join(process.cwd(), "lib/db/sqlite/migrations");
}

export function listSqliteMigrationFiles(): string[] {
  const dir = sqliteMigrationsDir();
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
}

export function applySqliteMigrations(database: Database.Database): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const appliedRows = database.prepare("SELECT id FROM schema_migrations").all() as Array<{ id: string }>;
  const applied = new Set(appliedRows.map((row) => row.id));
  const dir = sqliteMigrationsDir();

  for (const file of listSqliteMigrationFiles()) {
    if (applied.has(file)) {
      continue;
    }
    const sql = fs.readFileSync(path.join(dir, file), "utf8");
    database.exec(sql);
    database.prepare("INSERT INTO schema_migrations (id) VALUES (?)").run(file);
  }
}