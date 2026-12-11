import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { GET, PATCH } from "@/app/api/v1/settings/route";
import { POST as testPost } from "@/app/api/v1/settings/test/route";
import { closeDb, getDb } from "@/db";
import { settings } from "@/db/schema/settings";
import { readApiKeyFromEnv } from "@/lib/settings/effective";
import { testLlmConnection } from "@/lib/settings/test-connection";
import { getSettingsRow } from "@/lib/settings/store";

describe("LLM settings API", () => {
  beforeEach(async () => {
    const db = getDb();
    await db.delete(settings);
  });

  afterAll(async () => {
    await closeDb();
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
      vi.fn(async () => new Response(JSON.stringify({ models: [] }), { status: 200 })),
    );
    try {
      const response = await testPost(new Request("http://localhost/api/v1/settings/test", { method: "POST" }));
      expect(response.status).toBe(200);
      const body = (await response.json()) as { ok: boolean };
      expect(body.ok).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});