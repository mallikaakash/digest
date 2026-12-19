import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
import { current } from "@/lib/indexing/source";
import { plan, analyze, IndexError } from "@/lib/indexing/analysis";
import { getEffectiveLlmSettings } from "@/lib/settings/effective";
import { downloadArxivPdf } from "@/lib/arxiv/client";
import { isValidArxivId } from "@/lib/arxiv/ids";
import { findPaperById, updatePaper } from "@/lib/papers/repository";
import { ensurePaperStorageDir, paperPdfPath, paperPdfRelativePath } from "@/lib/storage/papers";
import { LlmCompletionError } from "@/lib/llm/complete-chat";
import { LlmNotConfiguredError } from "@/lib/llm/config";
type Context = { params: Promise<{ id: string }> };
export async function GET(_: Request, c: Context) {
  const row = current((await c.params).id);
  return Response.json(
    row ? { ...row, estimate: plan(row.source, await getEffectiveLlmSettings()) } : null,
  );
}
export async function POST(req: Request, c: Context) {
  const denied = rejectUnauthorizedMutation(req);
  if (denied) return denied;
  const { id } = await c.params;
  try {
    const body = await req.json();
    const paper = findPaperById(id);
    const source = current(id)?.source;
    if (!source || !paper) throw new IndexError("Index this paper first.");
    if (body.action === "clip") {
      const { evidenceClip } = await import("@/lib/indexing/clip");
      return Response.json(await evidenceClip(id, body.blockId));
    }
    if (body.action === "pdf") {
      if (!source.arxiv || !isValidArxivId(source.arxiv) || !/^[-\w]+$/.test(id) || paper.filePath)
        throw new IndexError("No PDF to fetch.");
      await ensurePaperStorageDir();
      await downloadArxivPdf(source.arxiv, paperPdfPath(id));
      updatePaper(id, { filePath: paperPdfRelativePath(id) });
      return Response.json({ ok: true });
    }
    if (
      body.action !== "analyze" ||
      paper.ingestStatus !== "ready" ||
      (source.gaps.length && body.partial !== true)
    )
      throw new IndexError("Confirm coverage before analysis.");
    return Response.json(await analyze(id, body.confirmation));
  } catch (e) {
    return apiError(
      422,
      "index_failed",
      e instanceof IndexError ||
        e instanceof LlmCompletionError ||
        e instanceof LlmNotConfiguredError
        ? e.message
        : "Request failed. Your source and completed passes are still saved.",
    );
  }
}
