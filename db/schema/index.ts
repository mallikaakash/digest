import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

/** Bootstrap table for Drizzle migrations; product tables arrive in US-003. */
export const digestMeta = pgTable("digest_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});