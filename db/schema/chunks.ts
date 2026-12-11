import { index, integer, pgTable, text, timestamp, uuid, vector } from "drizzle-orm/pg-core";

import { CHUNK_EMBEDDING_DIMENSIONS } from "@/lib/chunks/constants";

import { papers } from "./papers";

export { CHUNK_EMBEDDING_DIMENSIONS };

export const chunks = pgTable(
  "chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    paperId: uuid("paper_id")
      .notNull()
      .references(() => papers.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    section: text("section"),
    page: integer("page"),
    embedding: vector("embedding", { dimensions: CHUNK_EMBEDDING_DIMENSIONS }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("chunks_paper_id_idx").on(table.paperId)],
);