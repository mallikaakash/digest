import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { PATCH, GET } from "@/app/api/v1/settings/route";
import { clearSettingsTable } from "./store";
import { getEffectiveLlmSettings, getEffectiveEmbeddingSettings } from "./effective";
import { completeChatJson } from "@/lib/llm/complete-chat";
import { requireChatLlmConfig } from "@/lib/llm/config";
import { resolveEmbeddingProvider } from "@/lib/embeddings/provider";
import { saveKeys } from "./keys";
function patch(body: object, origin = "http://localhost") {
  return PATCH(
    new Request("http://localhost/api/v1/settings", {
      method: "PATCH",
      headers: { origin },
      body: JSON.stringify(body),
    }),
  );
}
describe("provider setup", () => {
  beforeEach(() => {
    clearSettingsTable();
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("OPENAI_CHAT_MODEL", "");
    vi.stubEnv("EMBEDDING_PROVIDER", "auto");
  });
  afterEach(() => {
    saveKeys([
      { role: "chat", url: "", key: null },
      { role: "embedding", url: "", key: null },
    ]);
    clearSettingsTable();
    vi.unstubAllEnvs();
  });
  it("indexes offline with no provider or network requests", async () => {
    const fetcher = vi.fn();
    expect((await getEffectiveLlmSettings()).llmProvider).toBe("disabled");
    const provider = await resolveEmbeddingProvider(fetcher);
    const [a, b, c] = await provider.embedDocuments([
      "machine learning",
      "learning machine",
      "particle physics",
    ]);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("routes independent credentials without exposing or forwarding them", async () => {
    const response = await patch({
      llmProvider: "openai_compatible",
      chatBaseUrl: "https://openrouter.ai/api/v1/",
      chatModel: "vendor/model",
      chatApiKey: "test-chat-secret",
      embeddingProvider: "openai_compatible",
      embeddingBaseUrl: "https://vectors.example/v1",
      embeddingModel: "embed",
      embeddingApiKey: "test-vector-secret",
    });
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain("secret");
    expect(await (await GET()).text()).not.toContain("secret");
    const fetcher = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const chat = String(url).endsWith("/chat/completions");
      expect(String(url)).toBe(
        chat ? "https://openrouter.ai/api/v1/chat/completions" : "https://vectors.example/v1/embeddings",
      );
      expect(new Headers(init?.headers).get("authorization")).toBe(
        chat ? "Bearer test-chat-secret" : "Bearer test-vector-secret",
      );
      expect(init?.redirect).toBe("error");
      return Response.json(
        chat
          ? { choices: [{ message: { content: '{"content":"ok"}' } }] }
          : { data: [{ embedding: [1, 2] }] },
      );
    });
    await completeChatJson(requireChatLlmConfig(await getEffectiveLlmSettings()), [], fetcher);
    await (await resolveEmbeddingProvider(fetcher)).embedDocuments(["sample"]);
    expect(fetcher).toHaveBeenCalledTimes(2);
    vi.stubEnv("OPENAI_API_KEY", "environment-key");
    await patch({ chatBaseUrl: "https://other.example/v1" });
    expect((await getEffectiveLlmSettings()).apiKey).toBeNull();
    expect((await getEffectiveEmbeddingSettings()).apiKey).toBe("test-vector-secret");
  });
  it("supports native messages and keyless loopback chat", async () => {
    await patch({
      llmProvider: "anthropic",
      chatModel: "model",
      chatBaseUrl: "https://api.anthropic.com/v1",
      chatApiKey: "example",
    });
    const result = await completeChatJson(
      requireChatLlmConfig(await getEffectiveLlmSettings()),
      [
        { role: "system", content: "policy" },
        { role: "user", content: "question" },
      ],
      async (url, init) => {
        expect(url).toBe("https://api.anthropic.com/v1/messages");
        expect(new Headers(init?.headers).get("x-api-key")).toBe("example");
        expect(JSON.parse(String(init?.body)).system).toBe("policy");
        return Response.json({ content: [{ type: "text", text: '{"content":"reply"}' }] });
      },
    );
    expect(result.content).toBe("reply");
    await patch({ llmProvider: "openai_compatible", chatBaseUrl: "http://127.0.0.1:1234/v1" });
    expect(requireChatLlmConfig(await getEffectiveLlmSettings()).apiKey).toBeNull();
  });
  it("rejects cross-site settings changes and insecure remote keys", async () => {
    expect((await patch({ llmProvider: "disabled" }, "https://outside.example")).status).toBe(403);
    expect((await patch({ chatBaseUrl: "http://outside.example/v1", chatApiKey: "key" })).status).toBe(
      400,
    );
  });
});
