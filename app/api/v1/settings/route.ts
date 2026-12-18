import { saveKeys } from "@/lib/settings/keys";
import { NextResponse } from "next/server";

import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
import { getSettingsResponseBody } from "@/lib/settings/effective";
import { parseSettingsPatch } from "@/lib/settings/parse-patch";
import { patchSettingsRow } from "@/lib/settings/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const body = await getSettingsResponseBody();
  return NextResponse.json(body);
}

export async function PATCH(request: Request) {
  const unauthorized = rejectUnauthorizedMutation(request);
  if (unauthorized) {
    return unauthorized;
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return apiError(400, "invalid_json", "Request body must be JSON");
  }

  const patch = parseSettingsPatch(json);
  if (!patch) {
    return apiError(
      400,
      "invalid_body",
      "PATCH body must include llmProvider, chatModel, chatBaseUrl, embeddingProvider, and/or embeddingModel",
    );
  }

  const changes: Parameters<typeof saveKeys>[0] = [];
  for (const role of ["chat", "embedding"] as const) {
    const key = (json as Record<string, unknown>)[role + "ApiKey"];
    if (key === undefined) continue;
    const url = role === "chat" ? patch.chatBaseUrl : patch.embeddingBaseUrl;
    if (
      key !== null &&
      (!url || typeof key !== "string" || !key.trim() || key.length > 8192 || /[\r\n]/.test(key))
    )
      return apiError(400, "key", "Enter a valid key and base URL");
    changes.push({ role, url: url || "", key: typeof key === "string" ? key.trim() : null });
  }
  saveKeys(changes);
  await patchSettingsRow(patch);
  const body = await getSettingsResponseBody();
  return NextResponse.json(body);
}
