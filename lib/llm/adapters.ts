import type { ChatMessage } from "./complete-chat";
import type { LlmProviderKind } from "@/lib/settings/types";
type ChatAdapter = {
  path: string;
  headers: (key: string | null) => Record<string, string>;
  body: (model: string, messages: ChatMessage[]) => object;
  text: (response: unknown) => string | undefined;
};
function bearer(key: string | null): Record<string, string> {
  return key ? { Authorization: "Bearer " + key } : {};
}
export const adapters: Record<Exclude<LlmProviderKind, "disabled">, ChatAdapter> = {
  openai_compatible: {
    path: "/chat/completions",
    headers: bearer,
    body: (model, messages) => ({ model, messages, stream: false }),
    text: (r) =>
      (r as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content,
  },
  ollama: {
    path: "/api/chat",
    headers: bearer,
    body: (model, messages) => ({ model, messages, stream: false, format: "json" }),
    text: (r) => (r as { message?: { content?: string } }).message?.content,
  },
  anthropic: {
    path: "/messages",
    headers: (key) => ({ "x-api-key": key || "", "anthropic-version": "2023-06-01" }),
    body: (model, messages) => ({
      model,
      max_tokens: 4096,
      system: messages
        .filter((m) => m.role === "system")
        .map((m) => m.content)
        .join("\n"),
      messages: messages.filter((m) => m.role !== "system"),
    }),
    text: (r) =>
      (r as { content?: { type: string; text?: string }[] }).content
        ?.filter((b) => b.type === "text")
        .map((b) => b.text)
        .join(""),
  },
};
