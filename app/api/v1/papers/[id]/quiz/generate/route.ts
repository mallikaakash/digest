import { NextResponse } from "next/server";

import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
import { LlmNotConfiguredError } from "@/lib/llm/config";
import { LlmCompletionError } from "@/lib/llm/complete-chat";
import { generateQuizForPaper } from "@/lib/quiz/generate";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const unauthorized = rejectUnauthorizedMutation(request);
  if (unauthorized) {
    return unauthorized;
  }

  const { id } = await context.params;

  try {
    const result = await generateQuizForPaper(id);
    if (!result.ok) {
      if (result.reason === "paper_not_found") {
        return apiError(404, "paper_not_found", "Paper not found");
      }
      if (result.reason === "paper_not_ready") {
        return apiError(409, "paper_not_ready", "Paper ingest is not ready for quizzes");
      }
      return apiError(409, "no_chunks", "Paper has no indexed chunks for quiz generation");
    }

    const invalidChoiceCount = result.quiz.questions.some((question) => question.choices.length !== 4);
    if (result.quiz.questions.length < 3 || invalidChoiceCount) {
      return apiError(502, "quiz_generation_failed", "Expected at least 3 questions with 4 choices");
    }

    return NextResponse.json(result.quiz);
  } catch (err) {
    if (err instanceof LlmNotConfiguredError) {
      return apiError(503, err.code, err.message);
    }
    if (err instanceof LlmCompletionError) {
      return apiError(502, "llm_completion_failed", err.message);
    }
    return apiError(503, "quiz_unavailable", "Quiz generation is temporarily unavailable");
  }
}