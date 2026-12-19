import { getDb } from "@/db";
import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = rejectUnauthorizedMutation(request);
  if (denied) return denied;
  const { id } = await context.params;
  const page = (await request.json().catch(() => null))?.page;
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000)
    return new Response(null, { status: 400 });
  const result = getDb()
    .prepare(
      "INSERT OR REPLACE INTO reading_progress(paper_id,page) SELECT id,? FROM papers WHERE id=?",
    )
    .run(page, id);
  return new Response(null, { status: result.changes ? 204 : 404 });
}
