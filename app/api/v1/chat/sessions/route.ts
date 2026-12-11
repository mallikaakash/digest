import { NextResponse } from "next/server";

import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
import { createMultiPaperSession } from "@/lib/chat/sessions";

export const dynamic = "force-dynamic";

function parsePaperIds(body: unknown): string[] | null {
  if (!body || typeof body !== "object") {
    return null;
  }
  const record = body as Record<string, unknown>;
  if (!Array.isArray(record.paperIds)) {
    return null;
  }
  if (!record.paperIds.every((id) => typeof id === "string" && id.length > 0)) {
    return null;
  }
  return record.paperIds;
}

export async function POST(request: Request) {
  const unauthorized = rejectUnauthorizedMutation(request);
  if (unauthorized) {
    return unauthorized;
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return apiError(400, "invalid_json", "Request body must be JSON");
  }

  const paperIds = parsePaperIds(json);
  if (!paperIds) {
    return apiError(400, "invalid_body", "Body must include paperIds: string[]");
  }

  const result = await createMultiPaperSession(paperIds);
  if (!result.ok) {
    if (result.reason === "too_many_papers") {
      return apiError(400, "too_many_papers", "Multi-paper sessions support at most 3 papers");
    }
    if (result.reason === "too_few_papers") {
      return apiError(400, "too_few_papers", "Multi-paper sessions require at least 2 papers");
    }
    if (result.reason === "papers_not_ready") {
      return apiError(409, "papers_not_ready", "All papers must be ingested and ready");
    }
    return apiError(400, "invalid_paper_ids", "paperIds must reference existing papers");
  }

  return NextResponse.json({ sessionId: result.sessionId, paperIds: result.paperIds }, { status: 201 });
}