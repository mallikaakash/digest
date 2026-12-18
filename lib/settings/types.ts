export const SETTINGS_ROW_ID = "default";
export type LlmProviderKind = "openai_compatible" | "ollama" | "anthropic" | "disabled";
export type EmbeddingProviderKind = "openai_compatible" | "ollama" | "local";
export const DEFAULT_OLLAMA_EMBED_MODEL = "nomic-embed-text";
export function loopback(host: string) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(host);
}
export function endpoint(value: string) {
  try {
    const u = new URL(value);
    if (
      (u.protocol !== "https:" && !(u.protocol === "http:" && loopback(u.hostname))) ||
      u.username ||
      u.password ||
      u.search ||
      u.hash
    )
      return null;
    return u.href.replace(/\/+$/, "");
  } catch {
    return null;
  }
}
