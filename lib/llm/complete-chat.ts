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

export async function completeChatJson(
  config: EffectiveLlmSettings & { chatModel: string },
  messages: ChatMessage[],
  fetchImpl: typeof fetch = fetch,
): Promise<LlmChatResult> {
  if (config.llmProvider === "ollama") {
    const response = await fetchImpl(`${config.chatBaseUrl}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: config.chatModel,
        messages,
        stream: false,
        format: "json",
      }),
    });
    if (!response.ok) {
      throw new LlmCompletionError(`Ollama chat failed (${response.status})`, response.status);
    }
    const body = (await response.json()) as { message?: { content?: string } };
    const raw = body.message?.content ?? "";
    const parsed = parseAssistantJson(raw);
    return { content: parsed.content, citedChunkIds: parsed.citedChunkIds };
  }

  const headers: HeadersInit = { "content-type": "application/json" };
  if (config.apiKey) {
    headers.Authorization = `Bearer ${config.apiKey}`;
  }

  const response = await fetchImpl(`${config.chatBaseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: config.chatModel,
      messages,
      response_format: { type: "json_object" },
      temperature: 0.2,
    }),
  });

  if (!response.ok) {
    throw new LlmCompletionError(`Chat completion failed (${response.status})`, response.status);
  }

  const body = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = body.choices?.[0]?.message?.content ?? "";
  const parsed = parseAssistantJson(raw);
  return { content: parsed.content, citedChunkIds: parsed.citedChunkIds };
}