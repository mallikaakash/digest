import { NextResponse } from "next/server";

import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
import { runPaperIngest } from "@/lib/ingest/run";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const unauthorized = rejectUnauthorizedMutation(request);
  if (unauthorized) {
    return unauthorized;
  }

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