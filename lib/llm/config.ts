import { loopback } from "@/lib/settings/types";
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
    throw new LlmNotConfiguredError("Chat model is not configured. Choose a chat model in Settings.");
  }

  if (
    config.llmProvider !== "ollama" &&
    !config.apiKey &&
    !loopback(new URL(config.chatBaseUrl).hostname)
  ) {
    throw new LlmNotConfiguredError("Enter the chat API key in Settings.");
  }

  return { ...config, chatModel: config.chatModel };
}
