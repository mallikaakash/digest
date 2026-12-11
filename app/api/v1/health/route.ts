import { NextResponse } from "next/server";

import { checkSqliteHealth } from "@/lib/db/sqlite/health";

export const dynamic = "force-dynamic";

export async function GET() {
  const sqliteHealth = checkSqliteHealth();
  if (!sqliteHealth.ok) {
    return NextResponse.json(
      {
        status: "error",
        sqlite: "error",
        db: "error",
        error: {
          code: "sqlite_unavailable",
          message: sqliteHealth.error ?? "SQLite check failed",
        },
      },
      { status: 503 },
    );
  }

  return NextResponse.json({
    status: "ok",
    sqlite: "ok",
    db: "ok",
  });
}