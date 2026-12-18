import { getDb } from "@/db";

import { SETTINGS_ROW_ID, type EmbeddingProviderKind, type LlmProviderKind } from "./types";

export type SettingsRow = {
  id: string;
  llmProvider: LlmProviderKind;
  chatModel: string | null;
  chatBaseUrl: string | null;
  embeddingProvider: EmbeddingProviderKind | null;
  embeddingBaseUrl: string | null;
  embeddingModel: string | null;
  updatedAt: string;
};

export type SettingsPatch = {
  llmProvider?: LlmProviderKind;
  chatModel?: string | null;
  chatBaseUrl?: string | null;
  embeddingProvider?: EmbeddingProviderKind;
  embeddingBaseUrl?: string | null;
  embeddingModel?: string | null;
};

type SettingsSqlRow = {
  id: string;
  llm_provider: string;
  chat_model: string | null;
  chat_base_url: string | null;
  embedding_provider: string | null;
  embedding_base_url: string | null;
  embedding_model: string | null;
  updated_at: string;
};

function normalizeLlmProvider(value: string): LlmProviderKind {
  if (value === "anthropic" || value === "disabled") return value;
  return value === "ollama" ? "ollama" : "openai_compatible";
}

function normalizeEmbeddingProvider(value: string | null): EmbeddingProviderKind | null {
  if (value === "local") return value;
  if (!value) {
    return null;
  }
  return value === "ollama" ? "ollama" : "openai_compatible";
}

function mapRow(row: SettingsSqlRow): SettingsRow {
  return {
    id: row.id,
    llmProvider: normalizeLlmProvider(row.llm_provider),
    chatModel: row.chat_model,
    chatBaseUrl: row.chat_base_url,
    embeddingProvider: normalizeEmbeddingProvider(row.embedding_provider),
    embeddingModel: row.embedding_model,
    embeddingBaseUrl: row.embedding_base_url,
    updatedAt: row.updated_at,
  };
}

const SELECT_SETTINGS = `SELECT id, llm_provider, chat_model, chat_base_url, embedding_provider, embedding_model, embedding_base_url, updated_at
  FROM settings WHERE id = ?`;

export async function getSettingsRow(): Promise<SettingsRow | null> {
  const db = getDb();
  const row = db.prepare(SELECT_SETTINGS).get(SETTINGS_ROW_ID) as SettingsSqlRow | undefined;
  return row ? mapRow(row) : null;
}

export async function patchSettingsRow(patch: SettingsPatch): Promise<SettingsRow> {
  const db = getDb();
  const existing = await getSettingsRow();

  const llmProvider = patch.llmProvider ?? existing?.llmProvider ?? "disabled";
  const chatModel = patch.chatModel !== undefined ? patch.chatModel : (existing?.chatModel ?? null);
  const chatBaseUrl =
    patch.chatBaseUrl !== undefined ? patch.chatBaseUrl : (existing?.chatBaseUrl ?? null);
  const embeddingProvider = patch.embeddingProvider ?? existing?.embeddingProvider ?? "local";
  const embeddingModel =
    patch.embeddingModel !== undefined ? patch.embeddingModel : (existing?.embeddingModel ?? null);

  const embeddingBaseUrl =
    patch.embeddingBaseUrl === undefined ? (existing?.embeddingBaseUrl ?? null) : patch.embeddingBaseUrl;
  db.prepare(
    "INSERT OR REPLACE INTO settings(id,llm_provider,chat_model,chat_base_url,embedding_provider,embedding_model,embedding_base_url) VALUES(?,?,?,?,?,?,?)",
  ).run(
    SETTINGS_ROW_ID,
    llmProvider,
    chatModel,
    chatBaseUrl,
    embeddingProvider,
    embeddingModel,
    embeddingBaseUrl,
  );

  const updated = await getSettingsRow();
  if (!updated) {
    throw new Error("settings row missing after patch");
  }
  return updated;
}

export function clearSettingsTable(): void {
  getDb().prepare("DELETE FROM settings").run();
}
