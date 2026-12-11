import { NextResponse } from "next/server";

import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
import { getStudyGoalById, setStudyGoalCompleted } from "@/lib/study-goals/store";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

function parseCompletedPatch(body: unknown): boolean | null {
  if (!body || typeof body !== "object") {
    return null;
  }
  const record = body as Record<string, unknown>;
  if (typeof record.completed !== "boolean") {
    return null;
  }
  return record.completed;
}

export async function PATCH(request: Request, context: RouteContext) {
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

  const completed = parseCompletedPatch(json);
  if (completed === null) {
    return apiError(400, "invalid_body", "Body must include completed: boolean");
  }

  const existing = await getStudyGoalById(id);
  if (!existing) {
    return apiError(404, "goal_not_found", "Study goal not found");
  }

  const updated = await setStudyGoalCompleted(id, completed);
  if (!updated) {
    return apiError(404, "goal_not_found", "Study goal not found");
  }

  return NextResponse.json(updated);
}