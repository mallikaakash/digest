import { createCanvas } from "@napi-rs/canvas";
import { PDFDocument } from "pdf-lib";
import { expect, it, afterAll } from "vitest";
import { GET } from "@/app/api/v1/papers/[id]/figures/[digest]/route";
import { closeDb } from "@/db";
import { current } from "@/lib/indexing/source";
import { cleanupPaperArtifacts } from "@/lib/test/seed-paper";
import { articlePdf, storeArticle } from "./web";

const base = new URL("https://huggingface.co/blog/test/example");
const canvas = createCanvas(32, 24);
canvas.getContext("2d").fillRect(0, 0, 16, 12);
const png = canvas.toBuffer("image/png");
const jpg = canvas.toBuffer("image/jpeg");
function post(images: string) {
  return `<html><body><main><div class="blog-content"><h1>Training results</h1>
<img src="/avatar"><div class="overflow-clip"><h2>Results</h2>
<p>We compared the results of three training runs using the <a href="/dataset">same data</a> and <a href="javascript:foo">same batch size</a>.</p>
${images}<table><tr><th>Run</th><th>Score</th></tr><tr><td>A</td><td>80</td></tr></table>
<pre>for i in runs:
    print(i)</pre></div></div><p>Unrelated comments</p></main></body></html>`;
}
afterAll(async () => {
  await closeDb();
});
it("preserves article order, captions, links and table rows, skipping page furniture", async () => {
  const calls: string[] = [];
  const out = await articlePdf(
    post(
      '<p><img data-src="/chart" alt="Performance"></p><img src="/chart"><img srcset="/small 1x, /large 2x" alt="thumbnail-A">',
    ),
    base,
    async (url) => {
      calls.push(url.pathname);
      return { url, data: url.pathname === "/large" ? jpg : png, mime: "image/jpeg" };
    },
  );
  expect(calls.sort()).toEqual(["/chart", "/large"]);
  expect(out.gaps).toEqual([]);
  expect(out.drafts.filter((b) => b.figure).map((b) => b.content)).toEqual([
    "Figure 1 · Performance",
    "Figure 2",
    "Figure 3",
  ]);
  expect(out.drafts.slice(-3).map((b) => b.content)).toEqual([
    "Run | Score",
    "A | 80",
    "for i in runs:\n    print(i)",
  ]);
  const pdf = await PDFDocument.load(out.bytes);
  expect(pdf.getPages()[0].node.Annots()?.size()).toBe(1);
  expect(out.drafts.every((b) => b.page && b.page <= pdf.getPageCount())).toBe(true);
});
it("reports blocked private images without losing the article", async () => {
  const out = await articlePdf(post('<img src="https://127.0.0.1/secret">'), base);
  expect(out.figures.size).toBe(0);
  expect(out.gaps).toContain("Figure 1 · image unavailable");
});
it("caches embedded images per paper and leaves remote references offline on HTML upload", async () => {
  const html = post(
    '<img src="data:image/png;base64,' + png.toString("base64") + '"><img src="/external">',
  );
  const result = await storeArticle(Buffer.from(html), base, "text/html", null);
  if (!("paperId" in result)) throw Error("Import failed");
  const id = result.paperId;
  try {
    const source = current(id)!.source;
    expect(source.gaps).toContain("Figure 2 · image unavailable");
    const digest = source.blocks.find((b) => b.figure)!.figure!;
    const read = (id: string) =>
      GET(new Request("http://localhost"), { params: Promise.resolve({ id, digest }) });
    const response = await read(id);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(png);
    expect((await read("unrelated")).status).toBe(404);
  } finally {
    await cleanupPaperArtifacts(id);
  }
});
