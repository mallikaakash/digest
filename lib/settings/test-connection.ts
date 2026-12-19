import { completeChatJson } from "@/lib/llm/complete-chat";
import { requireChatLlmConfig } from "@/lib/llm/config";
import type { EffectiveEmbeddingSettings, EffectiveLlmSettings } from "./effective";
import { resolveEmbeddingProvider } from "@/lib/embeddings/provider";
import { EmbeddingProviderError } from "@/lib/embeddings/provider";

export class LlmConnectionError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "LlmConnectionError";
  }
}

export class EmbeddingConnectionError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "EmbeddingConnectionError";
  }
}

export async function testLlmConnection(
  config: EffectiveLlmSettings,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; detail: string }> {
  if (config.llmProvider === "disabled") return { ok: true, detail: "Chat off" };
  if (config.chatModel) {
    try {
      await completeChatJson(
        requireChatLlmConfig(config),
        [{ role: "user", content: 'Reply with JSON {"content":"OK","citedChunkIds":[]}' }],
        fetchImpl,
      );
      return { ok: true, detail: "Model responded" };
    } catch (e) {
      throw new LlmConnectionError(e instanceof Error ? e.message : "Could not reach provider");
    }
  }
  if (config.llmProvider === "ollama") {
    const url = `${config.chatBaseUrl}/api/tags`;
    const res = await fetchImpl(url, { method: "GET" });
    if (!res.ok) {
      throw new LlmConnectionError(`Ollama tags request failed (${res.status})`, res.status);
    }
    return { ok: true, detail: "Ollama responded on /api/tags" };
  }

  throw new LlmConnectionError("Choose a chat model");
}

export async function testEmbeddingConnection(
  config: EffectiveEmbeddingSettings,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; detail: string }> {
  if (config.embeddingProvider === "local") return { ok: true, detail: "SQLite full-text index" };
  return testEmbeddingViaProvider(fetchImpl);
}

export async function testEmbeddingViaProvider(
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; detail: string }> {
  try {
    const provider = await resolveEmbeddingProvider(fetchImpl);
    await provider.embedDocuments(["digest probe"]);
    return { ok: true, detail: "Embedding provider returned a vector" };
  } catch (err) {
    if (err instanceof EmbeddingProviderError) {
      throw new EmbeddingConnectionError(err.message);
    }
    throw err;
  }
}
