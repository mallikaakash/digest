import { getDb } from "@/db";
import { isMark } from "@/lib/annotations";
import { apiError } from "@/lib/api/errors";
import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { paperExists } from "@/lib/papers/repository";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Context) {
  if (!new URL(request.url).searchParams.has("draft"))
    return apiError(400, "missing", "Select drafts");
  const { id } = await params;
  const rows = getDb()
    .prepare("SELECT body FROM note_drafts WHERE paper_id=? ORDER BY rowid DESC")
    .all(id) as { body: string }[];
  return Response.json(
    rows.map((row) => JSON.parse(row.body)),
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function PUT(request: Request, { params }: Context) {
  const rejected = rejectUnauthorizedMutation(request);
  if (rejected) return rejected;
  const { id } = await params;
  const mark: unknown = await request.json().catch(() => null);
  if (!isMark(mark))
    return apiError(400, "invalid_annotation", "Invalid annotation or selection too long");
  if (!paperExists(id)) return apiError(404, "missing", "Paper not found");
  if (new URL(request.url).searchParams.has("draft")) {
    getDb()
      .prepare("INSERT OR REPLACE INTO note_drafts(paper_id,id,body) VALUES(?,?,?)")
      .run(id, mark.id, JSON.stringify(mark));
    return Response.json({ saved: true });
  }
  getDb()
    .prepare(
      "INSERT INTO annotations(paper_id,id,body) VALUES(?,?,?) ON CONFLICT(paper_id,id) DO UPDATE SET body=excluded.body",
    )
    .run(id, mark.id, JSON.stringify(mark));
  return Response.json({ saved: true });
}
export async function DELETE(request: Request, { params }: Context) {
  const rejected = rejectUnauthorizedMutation(request);
  if (rejected) return rejected;
  const { id } = await params;
  const markId = new URL(request.url).searchParams.get("id");
  if (!markId) return apiError(400, "missing", "Select a mark");
  getDb().prepare("DELETE FROM note_drafts WHERE paper_id=? AND id=?").run(id, markId);
  if (!new URL(request.url).searchParams.has("draft"))
    getDb().prepare("DELETE FROM annotations WHERE paper_id=? AND id=?").run(id, markId);
  return Response.json({ deleted: true });
}
