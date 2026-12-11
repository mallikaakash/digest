import { NextResponse } from "next/server";

import { checkDatabaseHealth } from "@/lib/db/health";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      {
        status: "error",
        db: "error",
        pgvector: false,
        error: { code: "database_not_configured", message: "DATABASE_URL is not set" },
      },
      { status: 503 },
    );
  }

  const health = await checkDatabaseHealth();
  if (!health.ok) {
    return NextResponse.json(
      {
        status: "error",
        db: "error",
        pgvector: false,
        error: { code: "database_unavailable", message: health.error ?? "Database check failed" },
      },
      { status: 503 },
    );
  }

  return NextResponse.json({
    status: "ok",
    db: "ok",
    pgvector: health.pgvector,
  });
}