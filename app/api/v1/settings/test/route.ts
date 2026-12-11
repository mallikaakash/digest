import { NextResponse } from "next/server";

import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { getEffectiveEmbeddingSettings, getEffectiveLlmSettings } from "@/lib/settings/effective";
import {
  EmbeddingConnectionError,
  LlmConnectionError,
  testEmbeddingConnection,
  testLlmConnection,
} from "@/lib/settings/test-connection";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const unauthorized = rejectUnauthorizedMutation(request);
  if (unauthorized) {
    return unauthorized;
  }

  const chat: { ok: boolean; detail?: string; error?: string } = { ok: false };
  const embedding: { ok: boolean; detail?: string; error?: string } = { ok: false };

  try {
    const llmConfig = await getEffectiveLlmSettings();
    const chatResult = await testLlmConnection(llmConfig);
    chat.ok = true;
    chat.detail = chatResult.detail;
  } catch (err) {
    if (err instanceof LlmConnectionError) {
      chat.error = err.message;
    } else {
      chat.error = "Chat connection test failed";
    }
  }

  try {
    const embeddingConfig = await getEffectiveEmbeddingSettings();
    const embeddingResult = await testEmbeddingConnection(embeddingConfig);
    embedding.ok = true;
    embedding.detail = embeddingResult.detail;
  } catch (err) {
    if (err instanceof EmbeddingConnectionError) {
      embedding.error = err.message;
    } else {
      embedding.error = "Embedding connection test failed";
    }
  }

  const ok = chat.ok && embedding.ok;
  if (!ok) {
    return NextResponse.json(
      {
        ok: false,
        chat,
        embedding,
        error: {
          code: "settings_test_failed",
          message: "One or more connection probes failed",
        },
      },
      { status: 502 },
    );
  }

  return NextResponse.json({
    ok: true,
    chat,
    embedding,
    detail: `Chat: ${chat.detail}; Embeddings: ${embedding.detail}`,
  });
}