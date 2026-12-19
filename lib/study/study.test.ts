import { it, expect, vi, afterEach } from "vitest";
import { extractText } from "unpdf";
import { articlePdf, publicAddress, paperIdentifier, importLink } from "@/lib/papers/web";
import { seedReadyPaperFromFixture, cleanupPaperArtifacts } from "@/lib/test/seed-paper";
import { chunkPageTexts } from "@/lib/ingest/chunk";
import { archive } from "./archive";
import { guide, explain } from "./guide";
import { patchSettingsRow, clearSettingsTable } from "@/lib/settings/store";
import { runSinglePaperChat } from "@/lib/chat/single-paper";
import { getDb } from "@/db";
const ids: string[] = [];
async function seed() {
  const id = await seedReadyPaperFromFixture("Sample", "test/fixtures/minimal-text.pdf");
  ids.push(id);
  return id;
}
afterEach(async () => {
  for (const id of ids.splice(0)) await cleanupPaperArtifacts(id);
  vi.unstubAllEnvs();
  clearSettingsTable();
});
it("recognizes paper links and refuses nonpublic targets", async () => {
  expect(paperIdentifier(new URL("https://huggingface.co/papers/1706.03762"))).toBe("1706.03762");
  expect(paperIdentifier(new URL("https://arxiv.org/pdf/1706.03762.pdf"))).toBe("1706.03762");
  for (const ip of [
    "127.0.0.1",
    "10.0.0.1",
    "169.254.169.254",
    "::1",
    "::ffff:127.0.0.1",
    "fc00::1",
  ])
    expect(publicAddress(ip)).toBe(false);
  expect(publicAddress("1.1.1.1")).toBe(true);
  await expect(importLink("http://127.1/")).rejects.toThrow("public");
});
it.each(["article", "div"])("builds searchable PDFs from %s pages", async (tag) => {
  const { bytes } = await articlePdf(
    "<html><head><title>Study</title></head><body><nav>Hidden words</nav><" +
      tag +
      "><h1>Study</h1><p>" +
      "A reproducible experiment with café observations and measurable outcomes. ".repeat(20) +
      "</p></" +
      tag +
      "></body></html>",
    new URL("https://example.org/a"),
  );
  const { text } = await extractText(bytes, { mergePages: true });
  expect(text).toContain("café");
  expect(text).not.toContain("Hidden words");
});
it("indexes sections across page breaks", () => {
  expect(
    chunkPageTexts([
      { page: 1, text: "1 Introduction\nSome text.\n2.1 Methods\nDesign." },
      { page: 2, text: "Continuation.\nResults\nWe find a difference." },
    ]).map((c) => c.section),
  ).toEqual(["1 Introduction", "2.1 Methods", "2.1 Methods", "Results"]);
});
it("requires grounded section citations and caches explanations", async () => {
  const id = await seed(),
    entry = guide(id)[0];
  expect(entry.excerpt.quote).toContain("Digest");
  vi.stubEnv("OPENAI_API_KEY", "test-only");
  await patchSettingsRow({
    llmProvider: "openai_compatible",
    chatModel: "test",
    chatBaseUrl: "https://api.openai.com/v1",
  });
  const reply = (key: string, content = "Explanation") =>
    Response.json({
      choices: [{ message: { content: JSON.stringify({ content, citedChunkIds: [key] }) } }],
    });
  await expect(explain(id, entry.key, async () => reply("invalid"))).rejects.toThrow("citation");
  const send = vi.fn(async () => reply(entry.key));
  await explain(id, entry.key, send);
  await explain(id, entry.key, send);
  expect(send).toHaveBeenCalledTimes(1);
  expect(guide(id)[0].detail?.citations[0].page).toBe(1);
  const chat = vi
    .fn(async () => reply(entry.key))
    .mockImplementationOnce(async () => reply(entry.key, "fixture\ningest"));
  const answer = await runSinglePaperChat(id, "what is this?", chat, undefined, true);
  expect(answer.ok).toBe(true);
  expect(chat).toHaveBeenCalledTimes(2);
});
it.each([true, false])(
  "previews before any GitHub writes, private creation = %s",
  async (create) => {
    const id = await seed();
    const repo = {
      id: 3,
      full_name: "reader/digest-papers",
      private: true,
      default_branch: "main",
    };
    const writes: string[] = [];
    const send: typeof fetch = async (url, init) => {
      const path = String(url).replace("https://api.github.com", "");
      if (init?.method !== "GET") writes.push(path);
      if (path === "/user") return Response.json({ login: "reader" });
      if (path === "/user/repos" || path === "/repos/reader/digest-papers")
        return Response.json(repo);
      if (path.endsWith("/commits/main"))
        return Response.json({ sha: "base", commit: { tree: { sha: "old" } } });
      if (path.includes("/refs/")) expect(JSON.parse(String(init?.body)).force).toBe(false);
      if (path.endsWith("/git/blobs"))
        expect(
          Buffer.from(JSON.parse(String(init?.body)).content, "base64").toString(),
        ).not.toContain("sample-secret");
      return Response.json({ sha: "new" });
    };
    const input = {
      includePdf: true,
      create,
      repository: create ? "digest-papers" : repo.full_name,
      token: "sample-secret",
      reflection: "A finding",
    };
    const preview = await archive(id, input, send);
    expect(preview.files).toHaveLength(8);
    expect(preview.files.some((f) => f.name.endsWith("/blocks.jsonl"))).toBe(true);
    expect(writes).toEqual([]);
    const confirmed = { ...input, confirmation: preview.confirmation };
    await expect(archive(id, { ...confirmed, reflection: "Changed" }, send)).rejects.toThrow(
      "changed",
    );
    expect(writes).toEqual([]);
    await archive(id, confirmed, send);
    expect(writes.includes("/user/repos")).toBe(create);
    expect(writes.at(-1)).toContain("/refs/heads/main");
    expect(
      JSON.stringify(getDb().prepare("SELECT * FROM paper_archives WHERE paper_id=?").get(id)),
    ).not.toContain(input.token);
  },
);
it("limits exports to the personal archive and snapshots only the active comparison", async () => {
  const { createMultiPaperSession } = await import("@/lib/chat/sessions");
  const ids = [await seed(), await seed()];
  const session = await createMultiPaperSession(ids);
  if (!session.ok) throw Error("session");
  const input = {
    includePdf: true,
    session: session.sessionId,
    token: "token",
    reflection: "takeaways",
    repository: "digest-papers",
    create: false,
  };
  const send: typeof fetch = async (url) =>
    Response.json(
      String(url).endsWith("/user")
        ? { login: "reader" }
        : { id: 4, full_name: "reader/digest-papers", default_branch: "main", private: true },
    );
  await expect(
    archive(ids[0], { ...input, repository: "other/digest-papers" }, send),
  ).rejects.toThrow("your own");
  await expect(archive(ids[0], { ...input, repository: "reader/elsewhere" }, send)).rejects.toThrow(
    "repository",
  );
  const preview = await archive(ids[0], input, send);
  expect(preview.files.map((f) => f.name)).toEqual(
    expect.arrayContaining(["session.json", ...ids.map((id) => id + "/paper.pdf")]),
  );
  await expect(archive("unrelated", input, send)).rejects.toThrow("comparison");
});
