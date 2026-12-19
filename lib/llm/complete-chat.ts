import { adapters } from "./adapters";
import type { EffectiveLlmSettings } from "@/lib/settings/effective";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export class LlmCompletionError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "LlmCompletionError";
  }
}

export type LlmChatResult = {
  content: string;
  citedChunkIds: string[];
};

type ChatCompletionResponse = {
  content: string;
  citedChunkIds: string[];
};

function parseAssistantJson(raw: string): ChatCompletionResponse {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const jsonText = fenceMatch ? fenceMatch[1].trim() : trimmed;

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { content: trimmed, citedChunkIds: [] };
  }

  if (!parsed || typeof parsed !== "object") {
    return { content: trimmed, citedChunkIds: [] };
  }

  const record = parsed as Record<string, unknown>;
  const content = typeof record.content === "string" ? record.content : trimmed;
  const citedChunkIds = Array.isArray(record.citedChunkIds)
    ? record.citedChunkIds.filter((id): id is string => typeof id === "string")
    : [];

  return { content, citedChunkIds };
}

export async function completeRaw(
  config: EffectiveLlmSettings & { chatModel: string },
  messages: ChatMessage[],
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  if (config.llmProvider === "disabled")
    throw new LlmCompletionError("Choose a provider in Settings.");
  const adapter = adapters[config.llmProvider];
  const response = await fetchImpl(config.chatBaseUrl + adapter.path, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(120000),
    headers: { "Content-Type": "application/json", ...adapter.headers(config.apiKey) },
    body: JSON.stringify(adapter.body(config.chatModel, messages)),
  });
  if (!response.ok)
    throw new LlmCompletionError(
      "Chat request failed (" + response.status + "). Check your endpoint, model and key.",
      response.status,
    );
  const raw = adapter.text(await response.json());
  if (typeof raw !== "string" || !raw.trim())
    throw new LlmCompletionError("Provider did not return a text answer.");
  return raw;
}
export async function completeChatJson(
  ...args: Parameters<typeof completeRaw>
): Promise<LlmChatResult> {
  return parseAssistantJson(await completeRaw(...args));
}
