import { NextResponse } from "next/server";

import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
import { submitQuiz } from "@/lib/quiz/store";
import type { QuizSubmitAnswer } from "@/lib/quiz/types";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

function parseSubmitBody(body: unknown): QuizSubmitAnswer[] | null {
  if (!body || typeof body !== "object") {
    return null;
  }
  const record = body as Record<string, unknown>;
  if (!Array.isArray(record.answers)) {
    return null;
  }

  const answers: QuizSubmitAnswer[] = [];
  for (const item of record.answers) {
    if (!item || typeof item !== "object") {
      return null;
    }
    const answer = item as Record<string, unknown>;
    if (typeof answer.questionId !== "string" || !answer.questionId) {
      return null;
    }
    if (typeof answer.choiceIndex !== "number" || answer.choiceIndex < 0 || answer.choiceIndex > 3) {
      return null;
    }
    answers.push({ questionId: answer.questionId, choiceIndex: answer.choiceIndex });
  }

  return answers.length > 0 ? answers : null;
}

export async function POST(request: Request, context: RouteContext) {
  const unauthorized = rejectUnauthorizedMutation(request);
  if (unauthorized) {
    return unauthorized;
  }

  const { id } = await context.params;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return apiError(400, "invalid_json", "Request body must be JSON");
  }

  const answers = parseSubmitBody(json);
  if (!answers) {
    return apiError(400, "invalid_body", "Body must include answers: [{ questionId, choiceIndex }]");
  }

  const result = await submitQuiz(id, answers);
  if (!result) {
    return apiError(404, "quiz_not_found", "Quiz not found");
  }

  return NextResponse.json(result);
}