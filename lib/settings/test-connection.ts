import type { EffectiveLlmSettings } from "./effective";

export class LlmConnectionError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "LlmConnectionError";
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