import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const SETTINGS_ROW_ID = "default";

export const settings = pgTable("settings", {
  id: text("id").primaryKey(),
  llmProvider: text("llm_provider").notNull().default("openai_compatible"),
  chatModel: text("chat_model"),
  chatBaseUrl: text("chat_base_url"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type LlmProviderKind = "openai_compatible" | "ollama";