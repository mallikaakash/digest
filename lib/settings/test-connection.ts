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
  if (config.llmProvider === "ollama") {
    const url = `${config.chatBaseUrl}/api/tags`;
    const res = await fetchImpl(url, { method: "GET" });
    if (!res.ok) {
      throw new LlmConnectionError(`Ollama tags request failed (${res.status})`, res.status);
    }
    return { ok: true, detail: "Ollama responded on /api/tags" };
  }

  const url = `${config.chatBaseUrl}/models`;
  const headers: HeadersInit = {};
  if (config.apiKey) {
    headers.Authorization = `Bearer ${config.apiKey}`;
  }
  const res = await fetchImpl(url, { method: "GET", headers });
  if (!res.ok) {
    throw new LlmConnectionError(
      `OpenAI-compatible models request failed (${res.status})`,
      res.status,
    );
  }
  return { ok: true, detail: "OpenAI-compatible API responded on /models" };
}

export async function testEmbeddingConnection(
  config: EffectiveEmbeddingSettings,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: true; detail: string }> {
  if (config.embeddingProvider === "ollama") {
    const res = await fetchImpl(`${config.embeddingBaseUrl}/api/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: config.embeddingModel, input: "digest probe" }),
    });
    if (!res.ok) {
      throw new EmbeddingConnectionError(
        `Ollama embed request failed (${res.status})`,
        res.status,
      );
    }
    return { ok: true, detail: "Ollama responded on /api/embed" };
  }

  if (!config.apiKey) {
    throw new EmbeddingConnectionError("OPENAI_API_KEY is not set for embeddings");
  }

  const res = await fetchImpl(`${config.embeddingBaseUrl}/embeddings`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model: config.embeddingModel, input: "digest probe" }),
  });
  if (!res.ok) {
    throw new EmbeddingConnectionError(
      `OpenAI-compatible embeddings request failed (${res.status})`,
      res.status,
    );
  }
  return { ok: true, detail: "OpenAI-compatible API responded on /embeddings" };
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