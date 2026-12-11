export * from "./chunks";
export * from "./papers";
export * from "./settings";
export * from "./study-goals";

import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

/** Bootstrap table from US-002; retained for migration history. */
export const digestMeta = pgTable("digest_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});