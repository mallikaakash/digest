import { it, expect, vi } from "vitest";
import { seedReadyPaperFromFixture, cleanupPaperArtifacts } from "@/lib/test/seed-paper";
import { inspectPage, visualDrafts } from "./vision";
import { runPaperIngest } from "./run";
import { retrieveChunksForPaper } from "@/lib/chat/retrieve-chunks";
import { searchLibrary } from "@/lib/search/library-search";
import { listChunksForPaper } from "@/lib/chunks/repository";
it("renders a real PDF, grounds page questions, resumes and reindexes visual evidence with no cloud calls", async () => {
  vi.stubEnv("EMBEDDING_PROVIDER", "auto");
  const id = await seedReadyPaperFromFixture("Vision", "test/fixtures/minimal-text.pdf");
  try {
    let calls = 0;
    const send: typeof fetch = async (url, init) => {
      expect(String(url)).toMatch(/^http:\/\/127\.0\.0\.1:8091\/v1\//);
      if (String(url).endsWith("/models"))
        return Response.json({ data: [{ id: "digest-vision" }] });
      const payload = JSON.parse(String(init?.body));
      expect(payload.messages[1].content[0].image_url.url).toMatch(/^data:image\/png;base64,iVBOR/);
      calls++;
      return Response.json({
        choices: [{ message: { content: "Table 7. Delta baseline 31.8 percent." } }],
      });
    };
    expect(listChunksForPaper(id)[0].embedding).toBeNull();
    await inspectPage(id, 1, undefined, send);
    await inspectPage(id, 1, undefined, send);
    expect(calls).toBe(1);
    expect(
      (await inspectPage(id, 1, "What is the baseline?", send)).answer?.citations[0],
    ).toMatchObject({ paperId: id, page: 1, section: "Original page image" });
    expect(calls).toBe(2);
    expect((await runPaperIngest(id)).status).toBe("ready");
    expect(visualDrafts(id)).toHaveLength(1);
    expect((await retrieveChunksForPaper(id, "What does Table 7 report?"))[0].section).toContain(
      "Visual evidence",
    );
    expect((await searchLibrary("baseline delta"))[0].paperId).toEqual(id);
    await expect(inspectPage(id, 100, undefined, send)).rejects.toThrow("Invalid page");
  } finally {
    await cleanupPaperArtifacts(id);
    vi.unstubAllEnvs();
  }
});
