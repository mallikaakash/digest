import fs from "node:fs/promises";

import { lookupPaperPdfFile } from "@/lib/papers/file-path";
import { apiError } from "@/lib/api/errors";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const lookup = await lookupPaperPdfFile(id);

  if (lookup.status === "not_found") {
    return apiError(404, "paper_not_found", "Paper not found");
  }

  if (lookup.status === "no_file") {
    return apiError(404, "paper_file_unavailable", "PDF is not available for this paper yet");
  }

  const bytes = await fs.readFile(lookup.absolutePath);
  if (!bytes.subarray(0, 5).toString("utf8").startsWith("%PDF")) {
    return apiError(500, "invalid_paper_file", "Stored paper file is not a valid PDF");
  }

  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${encodeURIComponent(id)}.pdf"`,
      "Cache-Control": "private, max-age=60",
    },
  });
}