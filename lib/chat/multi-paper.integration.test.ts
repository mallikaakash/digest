import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as createSession } from "@/app/api/v1/chat/sessions/route";
import { POST as postMessage } from "@/app/api/v1/chat/sessions/[id]/messages/route";
import { closeDb } from "@/db";
import { clearChatTables } from "@/lib/chat/sessions";
import { clearSettingsTable } from "@/lib/settings/store";
import { listChunksForPaper } from "@/lib/chunks/repository";
import { patchSettingsRow } from "@/lib/settings/store";
import { cleanupPaperArtifacts, seedReadyPaperFromFixture } from "@/lib/test/seed-paper";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");

describe("multi-paper chat sessions", () => {
  const createdIds: string[] = [];

  beforeEach(async () => {
    clearChatTables();
    clearSettingsTable();
    process.env.OPENAI_API_KEY = "test-multi-chat-key";
    await patchSettingsRow({
      llmProvider: "openai_compatible",
      chatModel: "gpt-4o-mini",
    });
  });

  afterAll(async () => {
    for (const id of createdIds) {
      await cleanupPaperArtifacts(id);
    }
    await closeDb();
  });

  it("creates session with 2 papers, rejects 4, and cites both paperIds", async () => {
    const paperA = await seedReadyPaperFromFixture("Multi chat paper A", FIXTURE_PDF);
    const paperB = await seedReadyPaperFromFixture("Multi chat paper B", FIXTURE_PDF);
    const paperC = await seedReadyPaperFromFixture("Multi chat paper C", FIXTURE_PDF);
    const paperD = await seedReadyPaperFromFixture("Multi chat paper D", FIXTURE_PDF);
    createdIds.push(paperA, paperB, paperC, paperD);

    const fourPaperAttempt = await createSession(
      new Request("http://localhost/api/v1/chat/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ paperIds: [paperA, paperB, paperC, paperD] }),
      }),
    );
    expect(fourPaperAttempt.status).toBe(400);
    const fourBody = (await fourPaperAttempt.json()) as { error: { code: string } };
    expect(fourBody.error.code).toBe("too_many_papers");

    const createResponse = await createSession(
      new Request("http://localhost/api/v1/chat/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ paperIds: [paperA, paperB] }),
      }),
    );
    expect(createResponse.status).toBe(201);
    const session = (await createResponse.json()) as { sessionId: string };
    expect(session.sessionId).toBeTruthy();

    const chunkA = listChunksForPaper(paperA, 1)[0];
    const chunkB = listChunksForPaper(paperB, 1)[0];
    expect(chunkA).toBeDefined();
    expect(chunkB).toBeDefined();

    const citedChunkIds = [chunkA!.id, chunkB!.id];
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      content: "Paper A and paper B differ on the fixture details.",
                      citedChunkIds,
                    }),
                  },
                },
              ],
            }),
            { status: 200 },
          ),
      ),
    );

    try {
      const messageResponse = await postMessage(
        new Request("http://localhost", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ message: "Compare these two papers" }),
        }),
        { params: Promise.resolve({ id: session.sessionId }) },
      );

      expect(messageResponse.status).toBe(200);
      const body = (await messageResponse.json()) as {
        citations: Array<{ paperId: string }>;
      };
      const paperIds = new Set(body.citations.map((cite) => cite.paperId));
      expect(paperIds.has(paperA)).toBe(true);
      expect(paperIds.has(paperB)).toBe(true);
      expect(paperIds.size).toBeGreaterThanOrEqual(2);
      citedChunkIds[1] = "invented";
      const { runMultiPaperSessionMessage } = await import("./multi-paper");
      const rejected = await runMultiPaperSessionMessage(session.sessionId, "Compare the findings");
      expect(rejected).toMatchObject({
        ok: true,
        message: { citations: [], content: expect.stringContaining("couldn’t verify") },
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
