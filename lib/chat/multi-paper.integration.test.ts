import fs from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as createSession } from "@/app/api/v1/chat/sessions/route";
import { POST as postMessage } from "@/app/api/v1/chat/sessions/[id]/messages/route";
import { POST as ingestPost } from "@/app/api/v1/papers/[id]/ingest/route";
import { closeDb, getDb } from "@/db";
import { chunks } from "@/db/schema/chunks";
import { papers } from "@/db/schema/papers";
import { settings } from "@/db/schema/settings";
import { chatThreads } from "@/db/schema/chat";
import { patchSettingsRow } from "@/lib/settings/store";
import { paperPdfPath, paperPdfRelativePath } from "@/lib/storage/papers";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");

async function seedReadyPaper(title: string): Promise<string> {
  const db = getDb();
  const [paper] = await db
    .insert(papers)
    .values({
      source: "upload",
      title,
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

describe("multi-paper chat sessions", () => {
  const createdIds: string[] = [];

  beforeEach(async () => {
    const db = getDb();
    await db.delete(chatThreads);
    await db.delete(settings);
    process.env.OPENAI_API_KEY = "test-multi-chat-key";
    await patchSettingsRow({
      llmProvider: "openai_compatible",
      chatModel: "gpt-4o-mini",
    });
  });

  afterAll(async () => {
    const db = getDb();
    for (const id of createdIds) {
      await db.delete(papers).where(eq(papers.id, id));
      await fs.unlink(paperPdfPath(id)).catch(() => undefined);
    }
    await closeDb();
  });

  it("creates session with 2 papers, rejects 4, and cites both paperIds", async () => {
    const paperA = await seedReadyPaper("Multi chat paper A");
    const paperB = await seedReadyPaper("Multi chat paper B");
    const paperC = await seedReadyPaper("Multi chat paper C");
    const paperD = await seedReadyPaper("Multi chat paper D");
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

    const db = getDb();
    const chunkA = await db.select().from(chunks).where(eq(chunks.paperId, paperA)).limit(1);
    const chunkB = await db.select().from(chunks).where(eq(chunks.paperId, paperB)).limit(1);
    expect(chunkA[0]).toBeDefined();
    expect(chunkB[0]).toBeDefined();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    content: "Paper A and paper B differ on the fixture details.",
                    citedChunkIds: [chunkA[0]!.id, chunkB[0]!.id],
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
    } finally {
      vi.unstubAllGlobals();
    }
  });
});