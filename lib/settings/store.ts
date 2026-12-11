import { eq } from "drizzle-orm";

import { getDb } from "@/db";
import {
  SETTINGS_ROW_ID,
  type LlmProviderKind,
  settings,
} from "@/db/schema/settings";

export type SettingsRow = {
  id: string;
  llmProvider: LlmProviderKind;
  chatModel: string | null;
  chatBaseUrl: string | null;
  updatedAt: Date;
};

export type SettingsPatch = {
  llmProvider?: LlmProviderKind;
  chatModel?: string | null;
  chatBaseUrl?: string | null;
};

function normalizeProvider(value: string): LlmProviderKind {
  return value === "ollama" ? "ollama" : "openai_compatible";
}

export async function getSettingsRow(): Promise<SettingsRow | null> {
  const db = getDb();
  const [row] = await db.select().from(settings).where(eq(settings.id, SETTINGS_ROW_ID)).limit(1);
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    llmProvider: normalizeProvider(row.llmProvider),
    chatModel: row.chatModel,
    chatBaseUrl: row.chatBaseUrl,
    updatedAt: row.updatedAt,
  };
}

export async function patchSettingsRow(patch: SettingsPatch): Promise<SettingsRow> {
  const db = getDb();
  const existing = await getSettingsRow();

  const values = {
    id: SETTINGS_ROW_ID,
    llmProvider: patch.llmProvider ?? existing?.llmProvider ?? "openai_compatible",
    chatModel: patch.chatModel !== undefined ? patch.chatModel : (existing?.chatModel ?? null),
    chatBaseUrl:
      patch.chatBaseUrl !== undefined ? patch.chatBaseUrl : (existing?.chatBaseUrl ?? null),
    updatedAt: new Date(),
  };

  if (existing) {
    await db
      .update(settings)
      .set({
        llmProvider: values.llmProvider,
        chatModel: values.chatModel,
        chatBaseUrl: values.chatBaseUrl,
        updatedAt: values.updatedAt,
      })
      .where(eq(settings.id, SETTINGS_ROW_ID));
  } else {
    await db.insert(settings).values(values);
  }

  const updated = await getSettingsRow();
  if (!updated) {
    throw new Error("settings row missing after patch");
  }
  return updated;
}