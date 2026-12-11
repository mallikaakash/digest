import { defaultOllamaBaseUrl } from "@/lib/settings/effective";

export type OllamaDetectResult = {
  reachable: boolean;
  baseUrl: string;
  suggestedChatModel: string | null;
  suggestedEmbeddingModel: string | null;
};

function pickModel(names: string[], pattern: RegExp): string | null {
  const match = names.find((name) => pattern.test(name));
  return match ?? names[0] ?? null;
}

export async function detectOllama(
  baseUrl = defaultOllamaBaseUrl(),
  fetchImpl: typeof fetch = fetch,
): Promise<OllamaDetectResult> {
  const result: OllamaDetectResult = {
    reachable: false,
    baseUrl,
    suggestedChatModel: null,
    suggestedEmbeddingModel: null,
  };
  try {
    const res = await fetchImpl(`${baseUrl}/api/tags`, {
      method: "GET",
      signal: AbortSignal.timeout(2_000),
    });
    if (!res.ok) {
      return result;
    }
    const payload = (await res.json()) as { models?: Array<{ name: string }> };
    const names = payload.models?.map((row) => row.name) ?? [];
    result.reachable = true;
    result.suggestedChatModel = pickModel(names, /llama|mistral|gemma|qwen/i);
    result.suggestedEmbeddingModel = pickModel(names, /embed|nomic|mxbai/i);
  } catch {
    return result;
  }
  return result;
}