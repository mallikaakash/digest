import { inspectPage, VisionError } from "@/lib/ingest/vision";
import { getDb } from "@/db";
import { NextResponse } from "next/server";

import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
import { runSinglePaperChat } from "@/lib/chat/single-paper";
import { LlmNotConfiguredError } from "@/lib/llm/config";
import { LlmCompletionError } from "@/lib/llm/complete-chat";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

function parseChatBody(body: unknown): string | null {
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

  const message = parseChatBody(json);
  if (!message) {
    return apiError(400, "invalid_body", "Body must include a non-empty message string");
  }

  try {
    const sourcePage = (json as { sourcePage?: unknown }).sourcePage;
    if (
      sourcePage !== undefined &&
      (typeof sourcePage !== "number" || !Number.isSafeInteger(sourcePage) || sourcePage < 1)
    )
      return apiError(400, "invalid_page", "Invalid source page");
    const visionPage = (json as { visionPage?: unknown }).visionPage;
    if (visionPage !== undefined) {
      if (
        typeof visionPage !== "number" ||
        !Number.isSafeInteger(visionPage) ||
        visionPage < 1 ||
        message.length > 4000
      )
        return apiError(
          400,
          "invalid_request",
          "Choose a valid page and a question up to 4,000 characters.",
        );
      const { answer } = await inspectPage(id, visionPage, message);
      if (!answer) throw new VisionError("No visual answer returned.");
      getDb()
        .prepare("INSERT INTO paper_dialogue(paper_id,question,answer) VALUES (?,?,?)")
        .run(id, message, JSON.stringify(answer));
      return NextResponse.json(answer);
    }
    const result = await runSinglePaperChat(
      id,
      message,
      undefined,
      sourcePage,
      (json as { research?: unknown }).research === true,
    );
    if (!result.ok) {
      if (result.reason === "paper_not_found") {
        return apiError(404, "paper_not_found", "Paper not found");
      }
      if (result.reason === "paper_not_ready") {
        return apiError(409, "paper_not_ready", "Paper ingest is not ready for chat");
      }
      return apiError(400, "invalid_message", "Message must be non-empty");
    }

    if (result.message.citations.length)
      getDb()
        .prepare("INSERT INTO paper_dialogue(paper_id,question,answer) VALUES (?,?,?)")
        .run(id, message, JSON.stringify(result.message));
    return NextResponse.json(result.message);
  } catch (err) {
    if (err instanceof VisionError) return apiError(422, "vision_failed", err.message);
    if (err instanceof LlmNotConfiguredError) {
      return apiError(503, err.code, err.message);
    }
    if (err instanceof LlmCompletionError) {
      return apiError(502, "llm_completion_failed", err.message);
    }
    return apiError(503, "chat_unavailable", "Chat is temporarily unavailable");
  }
}
