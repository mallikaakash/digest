import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
import { connection, ConnectionError } from "@/lib/study/github";
import { configured } from "@/lib/study/github-config";
export async function POST(req: Request) {
  const denied = rejectUnauthorizedMutation(req);
  if (denied) return denied;
  if (
    !configured ||
    !req.headers.get("content-type")?.includes("application/json") ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return apiError(403, "forbidden", "GitHub authorization unavailable.");
  try {
    const { action, handle } = await req.json();
    return Response.json(await connection(action, handle), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return apiError(
      422,
      "connection_failed",
      e instanceof ConnectionError ? e.message : "Could not connect to GitHub. Try again.",
    );
  }
}
