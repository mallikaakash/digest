import { getDb } from "@/db";
export async function GET(_: Request, ctx: { params: Promise<{ id: string; digest: string }> }) {
  const { id, digest } = await ctx.params;
  const row = getDb()
    .prepare(
      "SELECT f.bytes,f.format FROM article_figures f JOIN paper_sources s USING(paper_id,revision) WHERE f.paper_id=? AND f.digest=? AND s.active=1",
    )
    .get(id, digest) as { format: string; bytes: Buffer } | undefined;
  if (!row) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(row.bytes), {
    headers: {
      "Content-Type": row.format === "png" ? "image/png" : "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400",
    },
  });
}
