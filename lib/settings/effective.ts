import type { EmbeddingProviderKind, LlmProviderKind } from "@/lib/settings/types";
import { DEFAULT_OLLAMA_EMBED_MODEL } from "@/lib/settings/types";

import { detectOllama } from "./detect-ollama";
import { getSettingsRow } from "./store";

export type EffectiveLlmSettings = {
  llmProvider: LlmProviderKind;
  chatModel: string | null;
  chatBaseUrl: string;
  apiKey: string | null;
  apiKeySource: "env" | "none";
};

export type EffectiveEmbeddingSettings = {
  embeddingProvider: EmbeddingProviderKind;
  embeddingModel: string;
  embeddingBaseUrl: string;
  apiKey: string | null;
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

async function resolveDefaultsForEmptyRow(): Promise<{
  llmProvider: LlmProviderKind;
  chatModel: string | null;
  chatBaseUrl: string;
  embeddingProvider: EmbeddingProviderKind;
  embeddingModel: string;
  ollamaDetected: boolean;
}> {
  const ollama = await detectOllama();
  if (ollama.reachable) {
    return {
      llmProvider: "ollama",
      chatModel: ollama.suggestedChatModel,
      chatBaseUrl: ollama.baseUrl,
      embeddingProvider: "ollama",
      embeddingModel: ollama.suggestedEmbeddingModel ?? DEFAULT_OLLAMA_EMBED_MODEL,
      ollamaDetected: true,
    };
  }
  return {
    llmProvider: "openai_compatible",
    chatModel: process.env.OPENAI_CHAT_MODEL?.trim() ?? null,
    chatBaseUrl: defaultOpenAiBaseUrl(),
    embeddingProvider: "openai_compatible",
    embeddingModel: process.env.OPENAI_EMBEDDING_MODEL?.trim() ?? "text-embedding-3-small",
    ollamaDetected: false,
  };
}

export async function getEffectiveLlmSettings(): Promise<EffectiveLlmSettings> {
  const row = await getSettingsRow();
  if (!row) {
    const defaults = await resolveDefaultsForEmptyRow();
    const apiKey = readApiKeyFromEnv();
    return {
      llmProvider: defaults.llmProvider,
      chatModel: defaults.chatModel,
      chatBaseUrl: trimSlash(defaults.chatBaseUrl),
      apiKey,
      apiKeySource: apiKey ? "env" : "none",
    };
  }

  const llmProvider = row.llmProvider;
  const chatModel = row.chatModel ?? process.env.OPENAI_CHAT_MODEL?.trim() ?? null;

  const chatBaseUrl =
    row.chatBaseUrl?.trim() ||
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

export async function getEffectiveEmbeddingSettings(): Promise<EffectiveEmbeddingSettings> {
  const row = await getSettingsRow();
  const llm = await getEffectiveLlmSettings();

  if (!row) {
    const defaults = await resolveDefaultsForEmptyRow();
    return {
      embeddingProvider: defaults.embeddingProvider,
      embeddingModel: defaults.embeddingModel,
      embeddingBaseUrl:
        defaults.embeddingProvider === "ollama" ? defaults.chatBaseUrl : defaultOpenAiBaseUrl(),
      apiKey: readApiKeyFromEnv(),
    };
  }

  const embeddingProvider =
    row.embeddingProvider ??
    (llm.llmProvider === "ollama" ? "ollama" : "openai_compatible");

  const embeddingModel =
    row.embeddingModel?.trim() ||
    (embeddingProvider === "ollama"
      ? DEFAULT_OLLAMA_EMBED_MODEL
      : (process.env.OPENAI_EMBEDDING_MODEL?.trim() ?? "text-embedding-3-small"));

  const embeddingBaseUrl =
    embeddingProvider === "ollama"
      ? llm.llmProvider === "ollama"
        ? llm.chatBaseUrl
        : defaultOllamaBaseUrl()
      : defaultOpenAiBaseUrl();

  return {
    embeddingProvider,
    embeddingModel,
    embeddingBaseUrl: trimSlash(embeddingBaseUrl),
    apiKey: readApiKeyFromEnv(),
  };
}

/** Public shape for GET /api/v1/settings (never includes secrets). */
export async function getSettingsResponseBody(): Promise<{
  llmProvider: LlmProviderKind;
  chatModel: string | null;
  chatBaseUrl: string;
  embeddingProvider: EmbeddingProviderKind;
  embeddingModel: string;
  apiKeyConfigured: boolean;
  apiKeySource: "env" | "none";
  ollamaDetected: boolean;
}> {
  const row = await getSettingsRow();
  const llm = await getEffectiveLlmSettings();
  const embedding = await getEffectiveEmbeddingSettings();
  const defaults = row ? null : await resolveDefaultsForEmptyRow();

  return {
    llmProvider: llm.llmProvider,
    chatModel: llm.chatModel,
    chatBaseUrl: llm.chatBaseUrl,
    embeddingProvider: embedding.embeddingProvider,
    embeddingModel: embedding.embeddingModel,
    apiKeyConfigured: llm.apiKeySource === "env",
    apiKeySource: llm.apiKeySource,
    ollamaDetected: defaults?.ollamaDetected ?? false,
  };
}