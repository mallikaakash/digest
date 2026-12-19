import { DEFAULT_OLLAMA_EMBED_MODEL, type LlmProviderKind, type EmbeddingProviderKind } from "./types";
import { getSettingsRow } from "./store";
import { storedKey } from "./keys";
export type EffectiveLlmSettings = {
  llmProvider: LlmProviderKind;
  chatModel: string | null;
  chatBaseUrl: string;
  apiKey: string | null;
  apiKeySource: "env" | "local" | "none";
};
export type EffectiveEmbeddingSettings = {
  embeddingProvider: EmbeddingProviderKind;
  embeddingModel: string;
  embeddingBaseUrl: string;
  apiKey: string | null;
};
export function defaultOpenAiBaseUrl() {
  return (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
}
export function defaultOllamaBaseUrl() {
  return (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/+$/, "");
}
export function readApiKeyFromEnv() {
  return process.env.OPENAI_API_KEY?.trim() || null;
}
export async function getEffectiveLlmSettings(): Promise<EffectiveLlmSettings> {
  const row = await getSettingsRow();
  const llmProvider =
    row?.llmProvider ??
    (readApiKeyFromEnv() || process.env.OPENAI_CHAT_MODEL ? "openai_compatible" : "disabled");
  const chatBaseUrl =
    row?.chatBaseUrl ||
    (llmProvider === "ollama"
      ? defaultOllamaBaseUrl()
      : llmProvider === "anthropic"
        ? "https://api.anthropic.com/v1"
        : llmProvider === "disabled"
          ? ""
          : defaultOpenAiBaseUrl());
  const chatModel =
    llmProvider === "disabled"
      ? null
      : row?.chatModel ||
        (llmProvider === "openai_compatible" ? process.env.OPENAI_CHAT_MODEL?.trim() : null) ||
        null;
  const local = storedKey("chat", chatBaseUrl);
  const env =
    llmProvider === "openai_compatible" && chatBaseUrl === defaultOpenAiBaseUrl()
      ? readApiKeyFromEnv()
      : null;
  return {
    llmProvider,
    chatBaseUrl,
    chatModel,
    apiKey: local || env,
    apiKeySource: local ? "local" : env ? "env" : "none",
  };
}
export async function getEffectiveEmbeddingSettings(): Promise<EffectiveEmbeddingSettings> {
  const row = await getSettingsRow();
  const embeddingProvider =
    row?.embeddingProvider ??
    (process.env.OPENAI_EMBEDDING_MODEL && readApiKeyFromEnv() ? "openai_compatible" : "local");
  if (embeddingProvider === "local")
    return { embeddingProvider, embeddingBaseUrl: "", embeddingModel: "sqlite-fts5-bm25", apiKey: null };
  const ollama = embeddingProvider === "ollama";
  const embeddingBaseUrl =
    row?.embeddingBaseUrl ||
    (ollama
      ? (row?.llmProvider === "ollama" && row.chatBaseUrl) || defaultOllamaBaseUrl()
      : defaultOpenAiBaseUrl());
  const embeddingModel =
    row?.embeddingModel ||
    (ollama
      ? DEFAULT_OLLAMA_EMBED_MODEL
      : process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small");
  const apiKey =
    storedKey("embedding", embeddingBaseUrl) ||
    (!ollama && embeddingBaseUrl === defaultOpenAiBaseUrl() ? readApiKeyFromEnv() : null);
  return { embeddingProvider, embeddingBaseUrl, embeddingModel, apiKey };
}
export async function getSettingsResponseBody() {
  const { apiKey, ...chat } = await getEffectiveLlmSettings();
  const { apiKey: embKey, ...embedding } = await getEffectiveEmbeddingSettings();
  return {
    ...chat,
    ...embedding,
    apiKeyConfigured: !!apiKey,
    embeddingKeyConfigured: !!embKey,
    configured: !!(await getSettingsRow()),
    ollamaDetected: false,
  };
}
