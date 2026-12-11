import type { EffectiveLlmSettings } from "@/lib/settings/effective";

export class LlmNotConfiguredError extends Error {
  readonly code = "llm_not_configured" as const;

  constructor(message: string) {
    super(message);
    this.name = "LlmNotConfiguredError";
  }
}

export function requireChatLlmConfig(config: EffectiveLlmSettings): EffectiveLlmSettings & {
  chatModel: string;
} {
  if (!config.chatModel) {
    throw new LlmNotConfiguredError(
      "Chat model is not configured. Set chatModel via /api/v1/settings or OPENAI_CHAT_MODEL.",
    );
  }

  if (config.llmProvider === "openai_compatible" && !config.apiKey) {
    throw new LlmNotConfiguredError(
      "OpenAI-compatible chat requires OPENAI_API_KEY in the environment.",
    );
  }

  return { ...config, chatModel: config.chatModel };
}