import { NextResponse } from "next/server";

import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
import { getEffectiveLlmSettings } from "@/lib/settings/effective";
import { LlmConnectionError, testLlmConnection } from "@/lib/settings/test-connection";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const unauthorized = rejectUnauthorizedMutation(request);
  if (unauthorized) {
    return unauthorized;
  }

  try {
    const config = await getEffectiveLlmSettings();
    const result = await testLlmConnection(config);
    return NextResponse.json({ ok: true, detail: result.detail });
  } catch (err) {
    if (err instanceof LlmConnectionError) {
      return apiError(502, "llm_unreachable", err.message);
    }
    return apiError(503, "test_failed", "Could not test LLM connection");
  }
}