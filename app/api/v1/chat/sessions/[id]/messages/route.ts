import { NextResponse } from "next/server";

import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
import { runMultiPaperSessionMessage } from "@/lib/chat/multi-paper";
import { LlmNotConfiguredError } from "@/lib/llm/config";
import { LlmCompletionError } from "@/lib/llm/complete-chat";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

function parseMessageBody(body: unknown): string | null {
  if (!body || typeof body !== "object") {
    return null;
  }
  const record = body as Record<string, unknown>;
  const value = record.message ?? record.content;
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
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

  const message = parseMessageBody(json);
  if (!message) {
    return apiError(400, "invalid_body", "Body must include a non-empty message string");
  }

  try {
    const result = await runMultiPaperSessionMessage(id, message);
    if (!result.ok) {
      if (result.reason === "session_not_found") {
        return apiError(404, "session_not_found", "Chat session not found");
      }
      return apiError(400, "invalid_message", "Message must be non-empty");
    }

    return NextResponse.json(result.message);
  } catch (err) {
    if (err instanceof LlmNotConfiguredError) {
      return apiError(503, err.code, err.message);
    }
    if (err instanceof LlmCompletionError) {
      return apiError(502, "llm_completion_failed", err.message);
    }
    return apiError(503, "chat_unavailable", "Chat is temporarily unavailable");
  }
}