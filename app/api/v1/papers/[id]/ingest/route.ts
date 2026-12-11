import { NextResponse } from "next/server";

import { apiError } from "@/lib/api/errors";
import { runPaperIngest } from "@/lib/ingest/run";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const result = await runPaperIngest(id);

  if (result.status === "failed" && result.error === "Paper not found") {
    return apiError(404, "paper_not_found", "Paper not found");
  }

  if (result.status === "failed") {
    return apiError(502, "ingest_failed", result.error);
  }

  return NextResponse.json({
    status: "ready",
    paperId: id,
    chunkCount: result.chunkCount,
  });
}