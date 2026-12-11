import fs from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as generateQuiz } from "@/app/api/v1/papers/[id]/quiz/generate/route";
import { POST as submitQuizRoute } from "@/app/api/v1/quizzes/[id]/submit/route";
import { POST as ingestPost } from "@/app/api/v1/papers/[id]/ingest/route";
import { closeDb, getDb } from "@/db";
import { papers } from "@/db/schema/papers";
import { settings } from "@/db/schema/settings";
import { quizzes } from "@/db/schema/quizzes";
import { patchSettingsRow } from "@/lib/settings/store";
import { paperPdfPath, paperPdfRelativePath } from "@/lib/storage/papers";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");

async function seedReadyPaper(): Promise<string> {
  const db = getDb();
  const [paper] = await db
    .insert(papers)
    .values({
      source: "upload",
      title: "Quiz integration test",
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

function mockQuestion(index: number) {
  return {
    prompt: `Question ${index}`,
    choices: ["Correct", "Wrong 1", "Wrong 2", "Wrong 3"],
    correctIndex: 0,
    explanation: `Explanation for question ${index} references the source chunk.`,
  };
}

describe("quiz generate and submit", () => {
  const createdIds: string[] = [];

  beforeEach(async () => {
    const db = getDb();
    await db.delete(quizzes);
    await db.delete(settings);
    process.env.OPENAI_API_KEY = "test-quiz-key";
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

  it("generates >=3 MCQs and scores submit with explanations on wrong answers", async () => {
    const paperId = await seedReadyPaper();
    createdIds.push(paperId);

    const mockPayload = {
      questions: [mockQuestion(1), mockQuestion(2), mockQuestion(3)],
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(mockPayload) } }],
          }),
          { status: 200 },
        ),
      ),
    );

    try {
      const generateResponse = await generateQuiz(new Request("http://localhost", { method: "POST" }), {
        params: Promise.resolve({ id: paperId }),
      });
      expect(generateResponse.status).toBe(200);
      const generated = (await generateResponse.json()) as {
        quizId: string;
        questions: Array<{ id: string; choices: string[] }>;
      };
      expect(generated.questions.length).toBeGreaterThanOrEqual(3);
      for (const question of generated.questions) {
        expect(question.choices).toHaveLength(4);
      }

      const submitResponse = await submitQuizRoute(
        new Request("http://localhost", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            answers: generated.questions.map((question, index) => ({
              questionId: question.id,
              choiceIndex: index === 0 ? 0 : 1,
            })),
          }),
        }),
        { params: Promise.resolve({ id: generated.quizId }) },
      );

      expect(submitResponse.status).toBe(200);
      const graded = (await submitResponse.json()) as {
        score: number;
        total: number;
        results: Array<{ correct: boolean; explanation?: string }>;
      };
      expect(typeof graded.score).toBe("number");
      expect(graded.total).toBe(generated.questions.length);
      expect(graded.results.some((row) => row.correct === false)).toBe(true);
      const wrong = graded.results.find((row) => !row.correct);
      expect(wrong?.explanation?.length).toBeGreaterThan(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});