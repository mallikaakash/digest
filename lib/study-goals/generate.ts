import { eq } from "drizzle-orm";

import { getDb } from "@/db";
import { chunks } from "@/db/schema/chunks";
import { papers } from "@/db/schema/papers";
import { completeChatJson, type ChatMessage } from "@/lib/llm/complete-chat";
import { requireChatLlmConfig } from "@/lib/llm/config";
import { getEffectiveLlmSettings } from "@/lib/settings/effective";

import { replaceStudyGoalsForPaper } from "./store";
import type { StudyGoalDto } from "./types";

export type GenerateGoalsResult =
  | { ok: true; goals: StudyGoalDto[] }
  | { ok: false; reason: "paper_not_found" | "paper_not_ready" | "no_chunks" };

type GeneratedGoalsPayload = {
  goals: Array<{ title: string; description?: string }>;
};

function parseGoalsJson(raw: string): GeneratedGoalsPayload | null {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const jsonText = fenceMatch ? fenceMatch[1].trim() : trimmed;

  try {
    const parsed = JSON.parse(jsonText) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    if (!Array.isArray(record.goals)) {
      return null;
    }
    const goals: Array<{ title: string; description?: string }> = [];
    for (const item of record.goals) {
      if (!item || typeof item !== "object") {
        continue;
      }
      const goal = item as Record<string, unknown>;
      if (typeof goal.title !== "string" || !goal.title.trim()) {
        continue;
      }
      goals.push({
        title: goal.title.trim(),
        description: typeof goal.description === "string" ? goal.description.trim() : undefined,
      });
    }

    return goals.length > 0 ? { goals } : null;
  } catch {
    return null;
  }
}

export async function generateStudyGoalsForPaper(
  paperId: string,
  fetchImpl?: typeof fetch,
): Promise<GenerateGoalsResult> {
  const db = getDb();
  const [paper] = await db.select().from(papers).where(eq(papers.id, paperId)).limit(1);
  if (!paper) {
    return { ok: false, reason: "paper_not_found" };
  }
  if (paper.ingestStatus !== "ready") {
    return { ok: false, reason: "paper_not_ready" };
  }

  const chunkRows = await db
    .select({ content: chunks.content, section: chunks.section })
    .from(chunks)
    .where(eq(chunks.paperId, paperId))
    .limit(12);

  if (chunkRows.length === 0) {
    return { ok: false, reason: "no_chunks" };
  }

  const config = requireChatLlmConfig(await getEffectiveLlmSettings());
  const context = chunkRows
    .map((row, index) => `[${index + 1}] ${row.section ?? "Section"}\n${row.content.slice(0, 600)}`)
    .join("\n\n");

  const messages: ChatMessage[] = [
    {
      role: "system",
      content:
        'Create study goals for a research paper. Respond JSON only: {"goals":[{"title":"...","description":"..."}]} with at least 3 concrete learning objectives.',
    },
    {
      role: "user",
      content: `Paper title: ${paper.title}\n\nChunks:\n${context}\n\nGenerate study goals.`,
    },
  ];

  const completion = await completeChatJson(config, messages, fetchImpl);
  const parsed = parseGoalsJson(completion.content);

  let goalInputs = parsed?.goals ?? [];
  if (goalInputs.length < 3) {
    goalInputs = chunkRows.slice(0, 5).map((row, index) => ({
      title: `Understand ${row.section ?? `section ${index + 1}`}`,
      description: row.content.slice(0, 120),
    }));
  }

  if (goalInputs.length < 3) {
    throw new Error("Could not produce at least 3 study goals");
  }

  const stored = await replaceStudyGoalsForPaper(paperId, goalInputs.slice(0, 8));
  return { ok: true, goals: stored };
}