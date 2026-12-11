import { CHUNK_EMBEDDING_DIMENSIONS } from "@/lib/chunks/constants";
import { fitEmbeddingDimensions } from "@/lib/embeddings/fit-dimensions";
import { getEffectiveEmbeddingSettings } from "@/lib/settings/effective";
import type { EffectiveEmbeddingSettings } from "@/lib/settings/effective";

export type EmbeddingProvider = {
  embedDocuments(texts: string[]): Promise<number[][]>;
};

export class EmbeddingProviderError extends Error {
  constructor(
    message: string,
    readonly code: "not_configured" | "request_failed",
  ) {
    super(message);
    this.name = "EmbeddingProviderError";
  }
}

function normalizeVector(values: number[]): number[] {
  const length = Math.hypot(...values);
  if (length === 0) {
    return values;
  }
  return values.map((value) => value / length);
}

export function deterministicEmbeddings(texts: string[]): number[][] {
  return texts.map((text) => {
    const vector = new Array<number>(CHUNK_EMBEDDING_DIMENSIONS).fill(0);
    for (let i = 0; i < text.length; i += 1) {
      const bucket = i % CHUNK_EMBEDDING_DIMENSIONS;
      vector[bucket] += text.charCodeAt(i) / 1024;
    }
    return normalizeVector(vector);
  });
}

export function createDeterministicEmbeddingProvider(): EmbeddingProvider {
  return {
    embedDocuments: async (texts) => deterministicEmbeddings(texts),
  };
}

function createOpenAiEmbeddingProvider(config: EffectiveEmbeddingSettings): EmbeddingProvider {
  const apiKey = config.apiKey;
  if (!apiKey) {
    throw new EmbeddingProviderError(
      "OPENAI_API_KEY is not set for embedding generation",
      "not_configured",
    );
  }

  return {
    embedDocuments: async (texts) => {
      if (texts.length === 0) {
        return [];
      }
      let response: Response;
      try {
        response = await fetch(`${config.embeddingBaseUrl}/embeddings`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ model: config.embeddingModel, input: texts }),
          signal: AbortSignal.timeout(60_000),
        });
      } catch {
        throw new EmbeddingProviderError("Embedding request failed", "request_failed");
      }

      if (!response.ok) {
        throw new EmbeddingProviderError(
          `Embedding request returned ${response.status}`,
          "request_failed",
        );
      }

      const payload = (await response.json()) as {
        data?: Array<{ embedding: number[] }>;
      };
      const embeddings = payload.data?.map((row) => fitEmbeddingDimensions(row.embedding)) ?? [];
      if (embeddings.length !== texts.length) {
        throw new EmbeddingProviderError("Embedding response size mismatch", "request_failed");
      }
      return embeddings;
    },
  };
}

function createOllamaEmbeddingProvider(
  config: EffectiveEmbeddingSettings,
  fetchImpl: typeof fetch = fetch,
): EmbeddingProvider {
  return {
    embedDocuments: async (texts) => {
      if (texts.length === 0) {
        return [];
      }
      const embeddings: number[][] = [];
      for (const text of texts) {
        let response: Response;
        try {
          response = await fetchImpl(`${config.embeddingBaseUrl}/api/embed`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ model: config.embeddingModel, input: text }),
            signal: AbortSignal.timeout(60_000),
          });
        } catch {
          throw new EmbeddingProviderError("Ollama embedding request failed", "request_failed");
        }
        if (!response.ok) {
          throw new EmbeddingProviderError(
            `Ollama embedding request returned ${response.status}`,
            "request_failed",
          );
        }
        const payload = (await response.json()) as { embeddings?: number[][]; embedding?: number[] };
        const vector =
          payload.embeddings?.[0] ??
          payload.embedding ??
          (Array.isArray(payload) ? (payload as number[]) : null);
        if (!vector || !Array.isArray(vector)) {
          throw new EmbeddingProviderError("Ollama embedding response invalid", "request_failed");
        }
        embeddings.push(fitEmbeddingDimensions(vector));
      }
      return embeddings;
    },
  };
}

export async function resolveEmbeddingProvider(
  fetchImpl: typeof fetch = fetch,
): Promise<EmbeddingProvider> {
  const mode = process.env.EMBEDDING_PROVIDER ?? "auto";
  if (mode === "deterministic") {
    return createDeterministicEmbeddingProvider();
  }

  const config = await getEffectiveEmbeddingSettings();

  if (config.embeddingProvider === "ollama") {
    return createOllamaEmbeddingProvider(config, fetchImpl);
  }

  if (config.apiKey) {
    return createOpenAiEmbeddingProvider(config);
  }

  if (mode === "auto" && process.env.NODE_ENV === "test") {
    return createDeterministicEmbeddingProvider();
  }

  throw new EmbeddingProviderError(
    "No embedding provider configured. Set OPENAI_API_KEY, configure Ollama embeddings in settings, or set EMBEDDING_PROVIDER=deterministic",
    "not_configured",
  );
}

/** @deprecated Use resolveEmbeddingProvider — kept as async alias for call sites. */
export async function getEmbeddingProvider(): Promise<EmbeddingProvider> {
  return resolveEmbeddingProvider();
}