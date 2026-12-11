import { sql } from "drizzle-orm";

import { getDb } from "@/db";

export type DatabaseHealth = {
  ok: boolean;
  pgvector: boolean;
  error?: string;
};

export async function checkDatabaseHealth(): Promise<DatabaseHealth> {
  try {
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    const rows = await db.execute<{ extname: string }>(
      sql`SELECT extname FROM pg_extension WHERE extname = 'vector'`,
    );
    const pgvector = rows.length > 0;
    return { ok: true, pgvector };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown database error";
    return { ok: false, pgvector: false, error: message };
  }
}