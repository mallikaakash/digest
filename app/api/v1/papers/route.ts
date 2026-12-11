import { NextResponse } from "next/server";

import { apiError } from "@/lib/api/errors";
import { importPaperByArxivId, parseImportBody } from "@/lib/papers/import-arxiv";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "invalid_json", "Request body must be JSON");
  }

  if (parseImportBody(body) === null && !("arxivId" in (body as object))) {
    return apiError(400, "invalid_json", "Expected JSON object with arxivId");
  }

  const result = await importPaperByArxivId(body);

  if ("httpStatus" in result) {
    return apiError(result.httpStatus, result.code, result.message);
  }

  if (result.status === "existing") {
    return NextResponse.json({ id: result.paperId }, { status: 200 });
  }

  return NextResponse.json({ id: result.paperId }, { status: 201 });
}