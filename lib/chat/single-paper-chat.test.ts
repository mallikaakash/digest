import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/v1/papers/[id]/chat/route";
import { closeDb } from "@/db";
import { clearSettingsTable } from "@/lib/settings/store";
import { listChunksForPaper } from "@/lib/chunks/repository";
import { patchSettingsRow } from "@/lib/settings/store";
import { cleanupPaperArtifacts, seedReadyPaperFromFixture } from "@/lib/test/seed-paper";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");
const FIXTURE_PHRASE = "Digest ingest fixture text";

describe("POST /api/v1/papers/:id/chat", () => {
  const createdIds: string[] = [];
  const previousOpenAiKey = process.env.OPENAI_API_KEY;
  const previousChatModel = process.env.OPENAI_CHAT_MODEL;

  beforeEach(async () => {
    clearSettingsTable();
    process.env.OPENAI_API_KEY = "test-chat-key";
    process.env.OPENAI_CHAT_MODEL = "gpt-4o-mini";
    await patchSettingsRow({
      llmProvider: "openai_compatible",
      chatModel: "gpt-4o-mini",
      chatBaseUrl: "https://api.openai.com/v1",
    });
  });

  afterAll(async () => {
    for (const id of createdIds) {
      await cleanupPaperArtifacts(id);
    }
    if (previousOpenAiKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = previousOpenAiKey;
    }
    if (previousChatModel === undefined) {
      delete process.env.OPENAI_CHAT_MODEL;
    } else {
      process.env.OPENAI_CHAT_MODEL = previousChatModel;
    }
    await closeDb();
  });

  it("returns 503 when LLM config is missing", async () => {
    delete process.env.OPENAI_API_KEY;
    await patchSettingsRow({ chatModel: null });

    const paperId = await seedReadyPaperFromFixture("Chat API test paper", FIXTURE_PDF);
    createdIds.push(paperId);

    const response = await POST(
      new Request("http://localhost/api/v1/papers/x/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: "What is this paper about?" }),
      }),
      { params: Promise.resolve({ id: paperId }) },
    );

    expect(response.status).toBe(503);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("llm_not_configured");
  });

  it("does not use another page to explain a selection", async () => {
    const paperId = await seedReadyPaperFromFixture("Selected text", FIXTURE_PDF);
    createdIds.push(paperId);
    const response = await POST(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ message: "Explain the selection", sourcePage: 2 }),
      }),
      { params: Promise.resolve({ id: paperId }) },
    );
    expect(response.status).toBe(200);
    expect((await response.json()).citations).toEqual([]);
  });
  it("returns assistant message with citations grounded in chunk text", async () => {
    const paperId = await seedReadyPaperFromFixture("Chat API test paper", FIXTURE_PDF);
    createdIds.push(paperId);

    const chunk = listChunksForPaper(paperId, 1)[0];
    expect(chunk).toBeDefined();

    const mockPayload = {
      choices: [
        {
          message: {
            content: JSON.stringify({
              content: "The fixture explains ingest behavior.",
              citedChunkIds: [chunk!.id],
            }),
          },
        },
      ],
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(mockPayload), { status: 200 })),
    );

    try {
      const response = await POST(
        new Request("http://localhost/api/v1/papers/x/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ message: `Explain ${FIXTURE_PHRASE}` }),
        }),
        { params: Promise.resolve({ id: paperId }) },
      );

      expect(response.status).toBe(200);
      const body = (await response.json()) as {
        content: string;
        citations: Array<{ paperId: string; chunkId: string; quote: string }>;
      };
      expect(typeof body.content).toBe("string");
      expect(body.content.length).toBeGreaterThan(0);
      expect(body.citations[0]).toEqual(
        expect.objectContaining({
          paperId,
          chunkId: chunk!.id,
          quote: expect.any(String),
        }),
      );
      expect(chunk!.content.includes(body.citations[0].quote)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
