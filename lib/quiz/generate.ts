import { eq } from "drizzle-orm";

import { getDb } from "@/db";
import { chunks } from "@/db/schema/chunks";
import { papers } from "@/db/schema/papers";
import { completeChatJson, type ChatMessage } from "@/lib/llm/complete-chat";
import { requireChatLlmConfig } from "@/lib/llm/config";
import { getEffectiveLlmSettings } from "@/lib/settings/effective";

import { replaceQuizForPaper, type QuizQuestionInput } from "./store";
import type { QuizGenerateResponse } from "./types";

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
      if (typeof correctIndex !== "number" || correctIndex < 0 || correctIndex > 3) {
        continue;
      }
      const explanation =
        typeof question.explanation === "string" ? question.explanation.trim() : "";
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

function fallbackQuestionsFromChunks(
  chunkRows: Array<{ id: string; content: string }>,
): ParsedQuestion[] {
  return chunkRows.slice(0, 5).map((row, index) => {
    const snippet = row.content.slice(0, 80).trim();
    const choices = [
      snippet,
      "Unrelated methodology detail",
      "A generic literature survey claim",
      "None of the above",
    ];
    return {
      prompt: `Which choice best matches chunk ${index + 1} from this paper?`,
      choices,
      correctIndex: 0,
      explanation: `The correct answer quotes the chunk: ${snippet}`,
      chunkId: row.id,
    };
  });
}

export async function generateQuizForPaper(
  paperId: string,
  fetchImpl?: typeof fetch,
): Promise<GenerateQuizResult> {
  const db = getDb();
  const [paper] = await db.select().from(papers).where(eq(papers.id, paperId)).limit(1);
  if (!paper) {
    return { ok: false, reason: "paper_not_found" };
  }
  if (paper.ingestStatus !== "ready") {
    return { ok: false, reason: "paper_not_ready" };
  }

  const chunkRows = await db
    .select({ id: chunks.id, content: chunks.content })
    .from(chunks)
    .where(eq(chunks.paperId, paperId))
    .limit(8);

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
        'Create multiple-choice quiz questions from paper chunks. Respond JSON only: {"questions":[{"prompt":"...","choices":["A","B","C","D"],"correctIndex":0,"explanation":"why the answer is correct and others are not","chunkId":"uuid"}]}. Each question must have exactly 4 choices and non-empty explanation.',
    },
    {
      role: "user",
      content: `Paper: ${paper.title}\n\nChunks:\n${context}\n\nGenerate at least 3 questions.`,
    },
  ];

  const completion = await completeChatJson(config, messages, fetchImpl);
  const parsed = parseQuizJson(completion.content);

  let questions = parsed ?? [];
  if (questions.length < 3) {
    questions = fallbackQuestionsFromChunks(chunkRows);
  }
  if (questions.length < 3) {
    throw new Error("Could not produce at least 3 quiz questions");
  }

  const stored = await replaceQuizForPaper(paperId, questions.slice(0, 8));
  return { ok: true, quiz: stored };
}