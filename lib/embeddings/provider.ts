import { CHUNK_EMBEDDING_DIMENSIONS } from "@/db/schema/chunks";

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

function embeddingBaseUrl(): string {
  return process.env.OPENAI_BASE_URL?.replace(/\/$/, "") ?? "https://api.openai.com/v1";
}

export function createOpenAiEmbeddingProvider(): EmbeddingProvider {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new EmbeddingProviderError(
      "OPENAI_API_KEY is not set for embedding generation",
      "not_configured",
    );
  }
  const model = process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small";

  return {
    embedDocuments: async (texts) => {
      if (texts.length === 0) {
        return [];
      }
      let response: Response;
      try {
        response = await fetch(`${embeddingBaseUrl()}/embeddings`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ model, input: texts }),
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
      const embeddings = payload.data?.map((row) => row.embedding) ?? [];
      if (embeddings.length !== texts.length) {
        throw new EmbeddingProviderError("Embedding response size mismatch", "request_failed");
      }
      return embeddings;
    },
  };
}

export function getEmbeddingProvider(): EmbeddingProvider {
  const mode = process.env.EMBEDDING_PROVIDER ?? "auto";
  if (mode === "deterministic") {
    return createDeterministicEmbeddingProvider();
  }
  if (process.env.OPENAI_API_KEY) {
    return createOpenAiEmbeddingProvider();
  }
  if (mode === "auto" && process.env.NODE_ENV === "test") {
    return createDeterministicEmbeddingProvider();
  }
  throw new EmbeddingProviderError(
    "No embedding provider configured. Set OPENAI_API_KEY or EMBEDDING_PROVIDER=deterministic",
    "not_configured",
  );
}