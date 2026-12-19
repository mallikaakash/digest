import { getDb } from "@/db";
import { apiError } from "@/lib/api/errors";
import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { paperExists } from "@/lib/papers/repository";

function scopeOf(request: Request) {
  return new URL(request.url).searchParams.get("scope") || "";
}
export async function GET(request: Request) {
  const scope = scopeOf(request);
  const rows = getDb()
    .prepare("SELECT page, revision, body FROM canvases WHERE scope=?")
    .all(scope) as { page: number; revision: number; body: string }[];
  return Response.json(
    Object.fromEntries(
      rows.map(({ page, revision, body }) => [page, { revision, ...JSON.parse(body) }]),
    ),
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function PUT(request: Request) {
  const denied = rejectUnauthorizedMutation(request);
  if (denied) return denied;
  const scope = scopeOf(request);
  const data = await request.json().catch(() => null);
  if (
    !data ||
    !Number.isSafeInteger(data.page) ||
    (scope === "library" ? data.page !== 0 : data.page < 1) ||
    !Number.isSafeInteger(data.revision) ||
    data.revision < 0 ||
    !Array.isArray(data.elements) ||
    !data.elements.every(
      (el: unknown) =>
        el &&
        typeof el === "object" &&
        "id" in el &&
        typeof el.id === "string" &&
        "type" in el &&
        typeof el.type === "string",
    ) ||
    !data.files ||
    typeof data.files !== "object" ||
    Array.isArray(data.files) ||
    !Object.values(data.files).every(
      (file) =>
        file &&
        typeof file === "object" &&
        "dataURL" in file &&
        typeof file.dataURL === "string" &&
        file.dataURL.startsWith("data:image/"),
    )
  )
    return apiError(400, "invalid_scene", "Invalid canvas data");
  if (scope !== "library" && !paperExists(scope))
    return apiError(404, "missing", "Paper not found");
  const body = JSON.stringify({ elements: data.elements, files: data.files });
  const db = getDb();
  const result =
    data.revision === 0
      ? db
          .prepare("INSERT OR IGNORE INTO canvases(scope,paper_id,page,body) VALUES (?,?,?,?)")
          .run(scope, scope === "library" ? null : scope, data.page, body)
      : db
          .prepare(
            "UPDATE canvases SET body=?, revision=revision+1 WHERE scope=? AND page=? AND revision=?",
          )
          .run(body, scope, data.page, data.revision);
  if (!result.changes)
    return apiError(
      409,
      "conflict",
      "This canvas changed in another tab. Export your work before reloading.",
    );
  return Response.json({ revision: data.revision + 1 });
}
