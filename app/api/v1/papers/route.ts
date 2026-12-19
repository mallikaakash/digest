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

    const file = formData.get("file");
    if (file instanceof File && /\.(html?|xml)$/i.test(file.name)) {
      if (file.size > 4000000)
        return apiError(413, "article_too_large", "Saved article exceeds 4 MB.");
      try {
        const { storeArticle } = await import("@/lib/papers/web");
        const result = await storeArticle(
          Buffer.from(await file.arrayBuffer()),
          new URL("https://saved.invalid/"),
          file.type,
          null,
        );
        if ("httpStatus" in result) return apiError(result.httpStatus, result.code, result.message);
        return NextResponse.json({ id: result.paperId }, { status: 201 });
      } catch {
        return apiError(422, "invalid_article", "No readable article found. Try a saved PDF.");
      }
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

  if (body && typeof body === "object" && "url" in body && typeof body.url === "string") {
    try {
      const { importLink } = await import("@/lib/papers/web");
      const result = await importLink(body.url.trim());
      if ("httpStatus" in result) return apiError(result.httpStatus, result.code, result.message);
      return NextResponse.json(
        { id: result.paperId },
        { status: result.status === "existing" ? 200 : 201 },
      );
    } catch (e) {
      return apiError(
        400,
        "link_import_failed",
        e instanceof Error &&
          /^(Only public|Use a public|This |No readable|Article too|Too many|Page exceeds)/.test(
            e.message,
          )
          ? e.message
          : "Could not import this public link. Try uploading a PDF.",
      );
    }
  }
  if (
    parseImportBody(body) === null &&
    (!body || typeof body !== "object" || !("arxivId" in body))
  ) {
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
