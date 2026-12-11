import fs from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PATCH as patchGoal } from "@/app/api/v1/goals/[id]/route";
import { POST as generateGoals } from "@/app/api/v1/papers/[id]/goals/generate/route";
import { POST as ingestPost } from "@/app/api/v1/papers/[id]/ingest/route";
import { closeDb, getDb } from "@/db";
import { papers } from "@/db/schema/papers";
import { settings } from "@/db/schema/settings";
import { studyGoals } from "@/db/schema/study-goals";
import { patchSettingsRow } from "@/lib/settings/store";
import { getStudyGoalById } from "@/lib/study-goals/store";
import { paperPdfPath, paperPdfRelativePath } from "@/lib/storage/papers";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");

async function seedReadyPaper(): Promise<string> {
  const db = getDb();
  const [paper] = await db
    .insert(papers)
    .values({
      source: "upload",
      title: "Goals integration test",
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

describe("study goals generate and track", () => {
  const createdIds: string[] = [];

  beforeEach(async () => {
    const db = getDb();
    await db.delete(studyGoals);
    await db.delete(settings);
    process.env.OPENAI_API_KEY = "test-goals-key";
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

  it("generates at least 3 goals then persists completed toggle", async () => {
    const paperId = await seedReadyPaper();
    createdIds.push(paperId);

    const mockGoals = {
      goals: [
        { title: "Explain the fixture paragraph", description: "Summarize ingest fixture text." },
        { title: "Identify ingest pipeline steps", description: "Chunk and embed flow." },
        { title: "Relate goals to chat citations", description: "Ground answers in PDF chunks." },
      ],
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify(mockGoals),
                },
              },
            ],
          }),
          { status: 200 },
        ),
      ),
    );

    try {
      const generateResponse = await generateGoals(new Request("http://localhost", { method: "POST" }), {
        params: Promise.resolve({ id: paperId }),
      });
      expect(generateResponse.status).toBe(200);
      const generated = (await generateResponse.json()) as { goals: Array<{ id: string }> };
      expect(generated.goals.length).toBeGreaterThanOrEqual(3);

      const goalId = generated.goals[0].id;
      const patchResponse = await patchGoal(
        new Request("http://localhost", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ completed: true }),
        }),
        { params: Promise.resolve({ id: goalId }) },
      );
      expect(patchResponse.status).toBe(200);

      const stored = await getStudyGoalById(goalId);
      expect(stored?.completed).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});