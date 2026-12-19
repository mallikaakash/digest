import { it, expect, vi, afterEach } from "vitest";
import { gzipSync } from "node:zlib";
import { parseTex, unpack } from "./tex";
import { buildSource, current, saveSource } from "./source";
import { analyze, plan, verifyReport } from "./analysis";
import { indexFiles, restoreIndex } from "./portable";
import { deletePaperById, insertPaper } from "@/lib/papers/repository";
import { runPaperIngest } from "@/lib/ingest/run";
import { getEffectiveLlmSettings } from "@/lib/settings/effective";
import { patchSettingsRow, clearSettingsTable } from "@/lib/settings/store";
import { retrieveChunksForPaper } from "@/lib/chat/retrieve-chunks";
import { articleText } from "@/lib/papers/web";
import { importPaperByArxivId } from "@/lib/papers/import-arxiv";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  clearSettingsTable();
});
it("resolves TeX includes without executing input and records missing assets", () => {
  const docs = new Map([
    [
      "main.tex",
      Buffer.from(
        "\\begin{document}\n\\section{Results}\n\\input{parts/results}\n\\includegraphics{plot}\n\\end{document}",
      ),
    ],
    ["parts/results.tex", Buffer.from("Performance improved. \\label{res}")],
  ]);
  const parsed = parseTex(docs);
  expect(parsed.drafts[0].location).toContain("parts/results.tex");
  expect(parsed.drafts[0].section).toBe("Results");
  expect(parsed.gaps).toEqual(["Missing figure plot"]);
  docs.set("parts/results.tex", Buffer.from("\\input{../secret}"));
  expect(() => parseTex(docs)).toThrow("Unsafe");
  expect(() => unpack(Buffer.alloc(512, 1).fill(0, 100, 108))).toThrow();
});
it("pins TeX first, needs no PDF or model and rejects a different revision", async () => {
  const send = vi.fn(async (url: string) =>
    url.includes("query")
      ? new Response(
          "<opensearch:totalResults>1</opensearch:totalResults><entry><id>https://arxiv.org/abs/2401.01234v2</id><title>Source</title></entry>",
        )
      : new Response(
          new Uint8Array(
            gzipSync(
              "\\begin{document}\n\\section{Methods}\nUnique method described here.\\end{document}",
            ),
          ),
        ),
  );
  vi.stubGlobal("fetch", send);
  const result = await importPaperByArxivId({ arxivId: "2401.01234" });
  if (!("paperId" in result)) throw Error(result.message);
  try {
    expect(send.mock.calls[1][0]).toEqual("https://arxiv.org/src/2401.01234v2");
    expect(current(result.paperId)?.source.format).toBe("tex");
    expect((await runPaperIngest(result.paperId)).status).toBe("ready");
    expect(send).toHaveBeenCalledTimes(2);
    expect(await importPaperByArxivId({ arxivId: "2401.01234v1" })).toHaveProperty("httpStatus");
  } finally {
    deletePaperById(result.paperId);
  }
});
it("preserves table columns, math and rejects an abstract-only page", async () => {
  const url = new URL("https://example.com");
  const text =
    "A description of the experiment and the source material used in a controlled evaluation.".repeat(
      2,
    );
  const { drafts } = await articleText(
    "<html><body><article><h2>Results</h2><p>" +
      text +
      "<math alttext='a+b'></math></p><table><tr><th>Speed</th><th>Unit</th></tr><tr><td>20</td><td>ms</td></tr></table></article></body></html>",
    url,
  );
  expect(drafts.at(-1)?.content).toBe("20 | ms");
  expect(drafts[1].content).toContain("a+b");
  await expect(
    articleText("<article><h2>Abstract</h2><p>" + text + "</p></article>", url),
  ).rejects.toThrow("abstract");
});
it("resumes analysis, grounds chat and restores verified claims with no model", async () => {
  const { id } = insertPaper({ source: "upload", title: "Study" });
  try {
    const source = buildSource(
      id,
      Buffer.from("article"),
      { url: null, format: "html", gaps: [] },
      [
        {
          section: "Results",
          content: "Latency decreased by 12 ms in the measured sample.",
          location: "Results §1",
          page: null,
        },
      ],
    );
    saveSource(id, source);
    await runPaperIngest(id);
    const b = source.blocks[0],
      f = { text: "Latency fell by 12 ms", stated: { id: b.id, quote: b.content } };
    const report = {
      contribution: f,
      points: [f],
      limitations: [],
      questions: [{ ...f, reason: "Restricted sample", check: "Replicate" }],
    };
    expect(() =>
      verifyReport({ ...report, points: [{ ...f, text: "Latency fell by 13 ms" }] }, [b]),
    ).toThrow();
    expect(() =>
      verifyReport({ ...report, points: [{ ...f, stated: { id: b.id, quote: "unrelated" } }] }, [
        b,
      ]),
    ).toThrow();
    for (const text of ["Latency fell by 12 seconds", "Latency increased by 12 ms"]) {
      expect(() => verifyReport({ ...report, points: [{ ...f, text }] }, [b])).toThrow();
    }
    vi.stubEnv("OPENAI_API_KEY", "test-only");
    await patchSettingsRow({
      llmProvider: "openai_compatible",
      chatModel: "fixture",
      chatBaseUrl: "https://api.openai.com/v1",
    });
    const { fingerprint } = plan(source, await getEffectiveLlmSettings());
    let calls = 0;
    const send: typeof fetch = async (url, init) => {
      expect(String(url)).toBe("https://api.openai.com/v1/chat/completions");
      expect(String(init?.body)).toContain(b.id);
      if (++calls === 2) return new Response("", { status: 503 });
      return Response.json({ choices: [{ message: { content: JSON.stringify(report) } }] });
    };
    await expect(analyze(id, fingerprint, send)).rejects.toThrow("503");
    const analysis = await analyze(id, fingerprint, send);
    await runPaperIngest(id);
    await analyze(id, fingerprint, send);
    expect(calls).toBe(4);
    expect(analysis.coverage).toEqual([[b.id]]);
    const files = indexFiles({ source, analysis }, "Study", id);
    const get = (name: string) => files.find((f) => f.name.endsWith("/" + name))!.bytes.toString();
    deletePaperById(id);
    expect(() => restoreIndex(get("manifest.json"), "corrupt", get("claims.json"))).toThrow();
    expect(restoreIndex(get("manifest.json"), get("blocks.jsonl"), get("claims.json"))).toBe(id);
    expect(current(id)?.analysis?.points).toEqual([f]);
    expect((await retrieveChunksForPaper(id, "main contribution"))[0].content).toBe(b.content);
  } finally {
    deletePaperById(id);
  }
});
it("covers every block exactly once on long inputs and reviews original evidence", async () => {
  const { id } = insertPaper({ source: "upload", title: "Long" });
  try {
    const source = buildSource(
      id,
      Buffer.from("long"),
      { format: "html", url: null, gaps: [] },
      Array.from({ length: 32 }, (_, i) => ({
        content: "We observed a consistent result. " + "Detail ".repeat(200),
        location: "Section " + i,
        page: null,
        section: "Heading " + i,
      })),
    );
    saveSource(id, source);
    await runPaperIngest(id);
    vi.stubEnv("OPENAI_API_KEY", "test-only");
    await patchSettingsRow({
      llmProvider: "openai_compatible",
      chatModel: "fixture",
      chatBaseUrl: "https://api.openai.com/v1",
    });
    const estimate = plan(source, await getEffectiveLlmSettings());
    expect(estimate.groups).toBeGreaterThan(1);
    const seen: string[] = [];
    let calls = 0;
    const analysis = await analyze(id, estimate.fingerprint, async (_, init) => {
      const messages = JSON.parse(String(init?.body)).messages;
      const { input } = JSON.parse(messages[1].content);
      if (input.blocks && !input.draft) for (const b of input.blocks) seen.push(b.id);
      const key = input.blocks?.[0]?.id ?? input[0].contribution.stated.id;
      const f = {
        text: "The result was consistent.",
        stated: { id: key, quote: "We observed a consistent result." },
      };
      calls++;
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                contribution: f,
                points: [f],
                questions: [],
                limitations: [],
              }),
            },
          },
        ],
      });
    });
    expect(seen).toEqual(source.blocks.map((b) => b.id));
    expect(calls).toBeLessThanOrEqual(estimate.calls);
    expect(analysis.coverage.flat()).toEqual(seen);
  } finally {
    deletePaperById(id);
  }
});

it("creates a local clip of a verified PDF location and rejects other IDs", async () => {
  const { seedReadyPaperFromFixture, cleanupPaperArtifacts } =
    await import("@/lib/test/seed-paper");
  const { evidenceClip } = await import("./clip");
  const id = await seedReadyPaperFromFixture("Clip", "test/fixtures/minimal-text.pdf");
  try {
    const block = current(id)!.source.blocks[0];
    expect(block.rect).toHaveLength(4);
    const clip = await evidenceClip(id, block.id);
    expect(clip.png).toMatch(/^iVBOR/);
    await expect(evidenceClip(id, "unknown")).rejects.toThrow("location");
  } finally {
    await cleanupPaperArtifacts(id);
  }
});
