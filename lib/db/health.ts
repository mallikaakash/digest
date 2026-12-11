import { checkSqliteHealth } from "@/lib/db/sqlite/health";

export type DatabaseHealth = {
  ok: boolean;
  error?: string;
};

export async function checkDatabaseHealth(): Promise<DatabaseHealth> {
  const sqlite = checkSqliteHealth();
  return { ok: sqlite.ok, error: sqlite.error };
}