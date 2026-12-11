import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { GET, PATCH } from "@/app/api/v1/settings/route";
import { POST as testPost } from "@/app/api/v1/settings/test/route";
import { closeDb } from "@/db";
import { readApiKeyFromEnv } from "@/lib/settings/effective";
import { testLlmConnection } from "@/lib/settings/test-connection";
import { clearSettingsTable, getSettingsRow } from "@/lib/settings/store";

describe("LLM settings API", () => {
  beforeEach(() => {
    clearSettingsTable();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("PATCH persists embedding provider and model", async () => {
    const response = await PATCH(
      new Request("http://localhost/api/v1/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          embeddingProvider: "ollama",
          embeddingModel: "nomic-embed-text",
        }),
      }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      embeddingProvider: string;
      embeddingModel: string;
    };
    expect(body.embeddingProvider).toBe("ollama");
    expect(body.embeddingModel).toBe("nomic-embed-text");

    const row = await getSettingsRow();
    expect(row?.embeddingProvider).toBe("ollama");
    expect(row?.embeddingModel).toBe("nomic-embed-text");
  });

  it("PATCH persists chat model and base URL", async () => {
    const response = await PATCH(
      new Request("http://localhost/api/v1/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          llmProvider: "ollama",
          chatModel: "llama3.2",
          chatBaseUrl: "http://127.0.0.1:11434",
        }),
      }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      chatModel: string;
      chatBaseUrl: string;
      llmProvider: string;
    };
    expect(body.chatModel).toBe("llama3.2");
    expect(body.chatBaseUrl).toBe("http://127.0.0.1:11434");
    expect(body.llmProvider).toBe("ollama");

    const row = await getSettingsRow();
    expect(row?.chatModel).toBe("llama3.2");
    expect(row?.chatBaseUrl).toBe("http://127.0.0.1:11434");
  });

  it("reads API key from env when not stored in DB", async () => {
    const previous = process.env.OPENAI_API_KEY;
    process.env.OPENAI_API_KEY = "test-key-from-env";
    try {
      expect(readApiKeyFromEnv()).toBe("test-key-from-env");
      const getRes = await GET();
      const body = (await getRes.json()) as { apiKeyConfigured: boolean; apiKeySource: string };
      expect(body.apiKeyConfigured).toBe(true);
      expect(body.apiKeySource).toBe("env");
    } finally {
      if (previous === undefined) {
        delete process.env.OPENAI_API_KEY;
      } else {
        process.env.OPENAI_API_KEY = previous;
      }
    }
  });

  it("test connection returns 200 when Ollama mock responds", async () => {
    await PATCH(
      new Request("http://localhost/api/v1/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          llmProvider: "ollama",
          chatBaseUrl: "http://127.0.0.1:11434",
          embeddingProvider: "ollama",
          embeddingModel: "nomic-embed-text",
        }),
      }),
    );

    const mockFetch = vi.fn(async () => new Response(JSON.stringify({ models: [] }), { status: 200 }));
    const config = {
      llmProvider: "ollama" as const,
      chatModel: null,
      chatBaseUrl: "http://127.0.0.1:11434",
      apiKey: null,
      apiKeySource: "none" as const,
    };
    await expect(testLlmConnection(config, mockFetch as typeof fetch)).resolves.toEqual({
      ok: true,
      detail: "Ollama responded on /api/tags",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo) => {
        const url = typeof input === "string" ? input : input.url;
        if (url.includes("/api/tags")) {
          return new Response(JSON.stringify({ models: [] }), { status: 200 });
        }
        if (url.includes("/api/embed")) {
          return new Response(JSON.stringify({ embeddings: [[0.1, 0.2, 0.3]] }), { status: 200 });
        }
        if (url.includes("/embeddings")) {
          return new Response(JSON.stringify({ data: [{ embedding: [0.1] }] }), { status: 200 });
        }
        return new Response("{}", { status: 404 });
      }),
    );
    try {
      const response = await testPost(new Request("http://localhost/api/v1/settings/test", { method: "POST" }));
      expect(response.status).toBe(200);
      const body = (await response.json()) as {
        ok: boolean;
        chat: { ok: boolean };
        embedding: { ok: boolean };
      };
      expect(body.ok).toBe(true);
      expect(body.chat.ok).toBe(true);
      expect(body.embedding.ok).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});