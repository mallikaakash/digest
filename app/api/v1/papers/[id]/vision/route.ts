import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
import { inspectPage, VisionError } from "@/lib/ingest/vision";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = rejectUnauthorizedMutation(request);
  if (denied) return denied;
  if (!request.headers.get("content-type")?.includes("application/json"))
    return apiError(400, "invalid_request", "Expected JSON");
  const { id } = await context.params;
  const page = (await request.json().catch(() => null))?.page;
  if (!Number.isSafeInteger(page) || page < 1) return apiError(400, "invalid_page", "Invalid page");
  try {
    return Response.json(await inspectPage(id, page));
  } catch (e) {
    return apiError(
      422,
      "vision_failed",
      e instanceof VisionError ? e.message : "Unable to render the PDF page.",
    );
  }
}
