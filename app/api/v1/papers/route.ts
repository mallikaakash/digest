import { NextResponse } from "next/server";

import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
import { importPaperByArxivId, parseImportBody } from "@/lib/papers/import-arxiv";
import { importPaperFromUpload } from "@/lib/papers/upload-pdf";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const unauthorized = rejectUnauthorizedMutation(request);
  if (unauthorized) {
    return unauthorized;
  }

  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return apiError(400, "invalid_multipart", "Could not parse multipart form data");
    }

    const result = await importPaperFromUpload(formData);
    if ("httpStatus" in result) {
      return apiError(result.httpStatus, result.code, result.message);
    }
    return NextResponse.json({ id: result.paperId }, { status: 201 });
  }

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