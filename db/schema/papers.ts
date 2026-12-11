import {
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const paperSourceEnum = pgEnum("paper_source", ["arxiv", "upload"]);

export const ingestStatusEnum = pgEnum("ingest_status", [
  "pending",
  "processing",
  "ready",
  "failed",
]);

export const papers = pgTable(
  "papers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    source: paperSourceEnum("source").notNull(),
    arxivId: text("arxiv_id"),
    title: text("title").notNull(),
    authors: text("authors"),
    abstract: text("abstract"),
    filePath: text("file_path"),
    ingestStatus: ingestStatusEnum("ingest_status").notNull().default("pending"),
    ingestError: text("ingest_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("papers_arxiv_id_unique").on(table.arxivId)],
);