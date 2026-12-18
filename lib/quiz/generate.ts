import { findPaperById } from "@/lib/papers/repository";
import { listChunksForPaper } from "@/lib/chunks/repository";
import { completeChatJson, type ChatMessage } from "@/lib/llm/complete-chat";
import { requireChatLlmConfig } from "@/lib/llm/config";
import { getEffectiveLlmSettings } from "@/lib/settings/effective";

import { replaceQuizForPaper } from "./store";
import type { QuizGenerateResponse, QuizQuestionInput } from "./types";

export type GenerateQuizResult =
  | { ok: true; quiz: QuizGenerateResponse }
  | { ok: false; reason: "paper_not_found" | "paper_not_ready" | "no_chunks" };

type ParsedQuestion = QuizQuestionInput;

function parseQuizJson(raw: string): ParsedQuestion[] | null {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const jsonText = fenceMatch ? fenceMatch[1].trim() : trimmed;

  try {
    const parsed = JSON.parse(jsonText) as unknown;
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    if (!Array.isArray(record.questions)) {
      return null;
    }

    const questions: ParsedQuestion[] = [];
    for (const item of record.questions) {
      if (!item || typeof item !== "object") {
        continue;
      }
      const question = item as Record<string, unknown>;
      if (typeof question.prompt !== "string" || !question.prompt.trim()) {
        continue;
      }
      if (!Array.isArray(question.choices) || question.choices.length !== 4) {
        continue;
      }
      const choices = question.choices.map((choice) => String(choice));
      if (choices.some((choice) => !choice.trim())) {
        continue;
      }
      const correctIndex = question.correctIndex;
      if (
        typeof correctIndex !== "number" ||
        !Number.isInteger(correctIndex) ||
        correctIndex < 0 ||
        correctIndex > 3
      ) {
        continue;
      }
      const explanation = typeof question.explanation === "string" ? question.explanation.trim() : "";
      if (!explanation) {
        continue;
      }
      questions.push({
        prompt: question.prompt.trim(),
        choices,
        correctIndex,
        explanation,
        chunkId: typeof question.chunkId === "string" ? question.chunkId : null,
      });
    }

    return questions.length > 0 ? questions : null;
  } catch {
    return null;
  }
}

export async function generateQuizForPaper(
  paperId: string,
  fetchImpl?: typeof fetch,
): Promise<GenerateQuizResult> {
  const paper = findPaperById(paperId);
  if (!paper) {
    return { ok: false, reason: "paper_not_found" };
  }
  if (paper.ingestStatus !== "ready") {
    return { ok: false, reason: "paper_not_ready" };
  }

  const chunkRows = listChunksForPaper(paperId, 8).map((row) => ({
    id: row.id,
    content: row.content,
    page: row.page,
    section: row.section,
  }));

  if (chunkRows.length === 0) {
    return { ok: false, reason: "no_chunks" };
  }

  const config = requireChatLlmConfig(await getEffectiveLlmSettings());
  const context = chunkRows
    .map((row, index) => `[${index + 1}] chunkId=${row.id}\n${row.content.slice(0, 500)}`)
    .join("\n\n");

  const messages: ChatMessage[] = [
    {
      role: "system",
      content:
        'Create multiple-choice quiz questions from paper chunks. Respond JSON only: {"questions":[{"prompt":"...","choices":["A","B","C","D"],"correctIndex":0,"explanation":"why the answer is correct and others are not","chunkId":"uuid"}]}. Copy the exact chunkId from the passage supporting each answer. Each question must have exactly 4 choices and non-empty explanation.',
    },
    {
      role: "user",
      content: `Paper: ${paper.title}\n\nChunks:\n${context}\n\nGenerate at least 3 questions.`,
    },
  ];

  const completion = await completeChatJson(config, messages, fetchImpl);
  const parsed = parseQuizJson(completion.content);

  const questions = parsed ?? [];

  if (questions.length < 3) {
    throw new Error("Could not produce at least 3 quiz questions");
  }

  const items = questions.slice(0, 8);
  const sources = items.map(
    (q) =>
      chunkRows.find((c) => c.id === q.chunkId) ?? (chunkRows.length === 1 ? chunkRows[0] : undefined),
  );
  if (sources.some((c) => !c)) throw new Error("Missing quiz source");
  const stored = await replaceQuizForPaper(
    paperId,
    items.map((q, i) => ({ ...q, chunkId: sources[i]!.id })),
  );
  return {
    ok: true,
    quiz: {
      ...stored,
      questions: stored.questions.map((q, i) => {
        const c = sources[i]!;
        return {
          ...q,
          citation: {
            paperId,
            chunkId: c.id,
            quote: c.content.slice(0, 160),
            page: c.page,
            section: c.section,
          },
        };
      }),
    },
  };
}
