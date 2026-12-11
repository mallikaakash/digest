import type { LlmProviderKind } from "@/db/schema/settings";

import type { SettingsPatch } from "./store";

export function parseSettingsPatch(body: unknown): SettingsPatch | null {
  if (!body || typeof body !== "object") {
    return null;
  }
  const record = body as Record<string, unknown>;
  const patch: SettingsPatch = {};

  if ("llmProvider" in record) {
    const value = record.llmProvider;
    if (value !== "openai_compatible" && value !== "ollama") {
      return null;
    }
    patch.llmProvider = value satisfies LlmProviderKind;
  }

  if ("chatModel" in record) {
    const value = record.chatModel;
    if (value !== null && typeof value !== "string") {
      return null;
    }
    patch.chatModel = value === null ? null : value.trim() || null;
  }

  if ("chatBaseUrl" in record) {
    const value = record.chatBaseUrl;
    if (value !== null && typeof value !== "string") {
      return null;
    }
    patch.chatBaseUrl = value === null ? null : value.trim() || null;
  }

  if (Object.keys(patch).length === 0) {
    return null;
  }

  return patch;
}