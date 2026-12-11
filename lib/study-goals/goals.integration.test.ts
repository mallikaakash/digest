import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PATCH as patchGoal } from "@/app/api/v1/goals/[id]/route";
import { POST as generateGoals } from "@/app/api/v1/papers/[id]/goals/generate/route";
import { closeDb } from "@/db";
import { clearSettingsTable } from "@/lib/settings/store";
import { clearStudyGoalsTable } from "@/lib/study-goals/store";
import { patchSettingsRow } from "@/lib/settings/store";
import { getStudyGoalById } from "@/lib/study-goals/store";
import { cleanupPaperArtifacts, seedReadyPaperFromFixture } from "@/lib/test/seed-paper";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");

describe("study goals generate and track", () => {
  const createdIds: string[] = [];

  beforeEach(async () => {
    clearStudyGoalsTable();
    clearSettingsTable();
    process.env.OPENAI_API_KEY = "test-goals-key";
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

  it("generates at least 3 goals then persists completed toggle", async () => {
    const paperId = await seedReadyPaperFromFixture("Goals integration test", FIXTURE_PDF);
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