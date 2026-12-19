import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
import { archive, ArchiveError } from "@/lib/study/archive";
export async function POST(req: Request, c: { params: Promise<{ id: string }> }) {
  const denied = rejectUnauthorizedMutation(req);
  if (denied) return denied;
  if (!req.headers.get("content-type")?.includes("application/json"))
    return apiError(400, "invalid_request", "Expected JSON");
  try {
    return Response.json(await archive((await c.params).id, await req.json()));
  } catch (e) {
    return apiError(
      422,
      "archive_failed",
      e instanceof ArchiveError
        ? e.message
        : "Could not save this snapshot. Check GitHub and try again.",
    );
  }
}
