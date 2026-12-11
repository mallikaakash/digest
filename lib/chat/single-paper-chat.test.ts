import fs from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/v1/papers/[id]/chat/route";
import { POST as ingestPost } from "@/app/api/v1/papers/[id]/ingest/route";
import { closeDb, getDb } from "@/db";
import { chunks } from "@/db/schema/chunks";
import { papers } from "@/db/schema/papers";
import { settings } from "@/db/schema/settings";
import { patchSettingsRow } from "@/lib/settings/store";
import { paperPdfPath, paperPdfRelativePath } from "@/lib/storage/papers";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");
const FIXTURE_PHRASE = "Digest ingest fixture text";

async function seedReadyPaper(): Promise<string> {
  const db = getDb();
  const [paper] = await db
    .insert(papers)
    .values({
      source: "upload",
      title: "Chat API test paper",
      ingestStatus: "pending",
    })
    .returning();
  await fs.copyFile(FIXTURE_PDF, paperPdfPath(paper.id));
  await db
    .update(papers)
    .set({ filePath: paperPdfRelativePath(paper.id) })
    .where(eq(papers.id, paper.id));

  await ingestPost(new Request("http://localhost"), {
    params: Promise.resolve({ id: paper.id }),
  });

  return paper.id;
}

describe("POST /api/v1/papers/:id/chat", () => {
  const createdIds: string[] = [];
  const previousOpenAiKey = process.env.OPENAI_API_KEY;
  const previousChatModel = process.env.OPENAI_CHAT_MODEL;

  beforeEach(async () => {
    const db = getDb();
    await db.delete(settings);
    process.env.OPENAI_API_KEY = "test-chat-key";
    process.env.OPENAI_CHAT_MODEL = "gpt-4o-mini";
    await patchSettingsRow({
      llmProvider: "openai_compatible",
      chatModel: "gpt-4o-mini",
      chatBaseUrl: "https://api.openai.com/v1",
    });
  });

  afterAll(async () => {
    const db = getDb();
    for (const id of createdIds) {
      await db.delete(papers).where(eq(papers.id, id));
      await fs.unlink(paperPdfPath(id)).catch(() => undefined);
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

    const paperId = await seedReadyPaper();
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

  it("returns assistant message with citations grounded in chunk text", async () => {
    const paperId = await seedReadyPaper();
    createdIds.push(paperId);

    const db = getDb();
    const [chunk] = await db.select().from(chunks).where(eq(chunks.paperId, paperId)).limit(1);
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