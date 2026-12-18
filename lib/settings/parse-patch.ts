import { endpoint } from "./types";
import type { EmbeddingProviderKind, LlmProviderKind } from "@/lib/settings/types";

import type { SettingsPatch } from "./store";

export function parseSettingsPatch(body: unknown): SettingsPatch | null {
  if (!body || typeof body !== "object") {
    return null;
  }
  const record = body as Record<string, unknown>;
  const patch: SettingsPatch = {};

  if ("llmProvider" in record) {
    const value = record.llmProvider;
    if (
      value !== "openai_compatible" &&
      value !== "ollama" &&
      value !== "anthropic" &&
      value !== "disabled"
    ) {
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

  for (const key of ["chatBaseUrl", "embeddingBaseUrl"] as const) {
    if (!(key in record)) continue;
    const value = record[key];
    if (value === null) {
      patch[key] = null;
      continue;
    }
    if (typeof value !== "string") return null;
    const url = endpoint(value);
    if (!url) return null;
    patch[key] = url;
  }

  if ("embeddingProvider" in record) {
    const value = record.embeddingProvider;
    if (value !== "openai_compatible" && value !== "ollama" && value !== "local") {
      return null;
    }
    patch.embeddingProvider = value satisfies EmbeddingProviderKind;
  }

  if ("embeddingModel" in record) {
    const value = record.embeddingModel;
    if (value !== null && typeof value !== "string") {
      return null;
    }
    patch.embeddingModel = value === null ? null : value.trim() || null;
  }

  if (Object.keys(patch).length === 0) {
    return null;
  }

  return patch;
}
