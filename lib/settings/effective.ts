import type { LlmProviderKind } from "@/db/schema/settings";

import { getSettingsRow } from "./store";

export type EffectiveLlmSettings = {
  llmProvider: LlmProviderKind;
  chatModel: string | null;
  chatBaseUrl: string;
  apiKey: string | null;
  apiKeySource: "env" | "none";
};

function trimSlash(url: string): string {
  return url.replace(/\/$/, "");
}

export function defaultOpenAiBaseUrl(): string {
  return trimSlash(process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1");
}

export function defaultOllamaBaseUrl(): string {
  return trimSlash(process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434");
}

export function readApiKeyFromEnv(): string | null {
  const key = process.env.OPENAI_API_KEY?.trim();
  return key || null;
}

export async function getEffectiveLlmSettings(): Promise<EffectiveLlmSettings> {
  const row = await getSettingsRow();
  const llmProvider = row?.llmProvider ?? "openai_compatible";
  const chatModel = row?.chatModel ?? process.env.OPENAI_CHAT_MODEL?.trim() ?? null;

  const chatBaseUrl =
    row?.chatBaseUrl?.trim() ||
    (llmProvider === "ollama" ? defaultOllamaBaseUrl() : defaultOpenAiBaseUrl());

  const apiKey = readApiKeyFromEnv();

  return {
    llmProvider,
    chatModel,
    chatBaseUrl: trimSlash(chatBaseUrl),
    apiKey,
    apiKeySource: apiKey ? "env" : "none",
  };
}

/** Public shape for GET /api/v1/settings (never includes secrets). */
export async function getSettingsResponseBody(): Promise<{
  llmProvider: LlmProviderKind;
  chatModel: string | null;
  chatBaseUrl: string;
  apiKeyConfigured: boolean;
  apiKeySource: "env" | "none";
}> {
  const effective = await getEffectiveLlmSettings();
  return {
    llmProvider: effective.llmProvider,
    chatModel: effective.chatModel,
    chatBaseUrl: effective.chatBaseUrl,
    apiKeyConfigured: effective.apiKeySource === "env",
    apiKeySource: effective.apiKeySource,
  };
}