import { NextResponse } from "next/server";

import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
import { LlmNotConfiguredError } from "@/lib/llm/config";
import { LlmCompletionError } from "@/lib/llm/complete-chat";
import { generateStudyGoalsForPaper } from "@/lib/study-goals/generate";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const unauthorized = rejectUnauthorizedMutation(request);
  if (unauthorized) {
    return unauthorized;
  }

  const { id } = await context.params;

  try {
    const result = await generateStudyGoalsForPaper(id);
    if (!result.ok) {
      if (result.reason === "paper_not_found") {
        return apiError(404, "paper_not_found", "Paper not found");
      }
      if (result.reason === "paper_not_ready") {
        return apiError(409, "paper_not_ready", "Paper ingest is not ready for goals");
      }
      return apiError(409, "no_chunks", "Paper has no indexed chunks for goal generation");
    }

    if (result.goals.length < 3) {
      return apiError(502, "goals_generation_failed", "Expected at least 3 goals");
    }

    return NextResponse.json({ goals: result.goals });
  } catch (err) {
    if (err instanceof LlmNotConfiguredError) {
      return apiError(503, err.code, err.message);
    }
    if (err instanceof LlmCompletionError) {
      return apiError(502, "llm_completion_failed", err.message);
    }
    return apiError(503, "goals_unavailable", "Study goals are temporarily unavailable");
  }
}