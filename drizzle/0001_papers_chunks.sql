CREATE TYPE "public"."ingest_status" AS ENUM('pending', 'processing', 'ready', 'failed');--> statement-breakpoint
CREATE TYPE "public"."paper_source" AS ENUM('arxiv', 'upload');--> statement-breakpoint
CREATE TABLE "chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"paper_id" uuid NOT NULL,
	"content" text NOT NULL,
	"section" text,
	"page" integer,
	"embedding" vector(1536),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "papers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" "paper_source" NOT NULL,
	"arxiv_id" text,
	"title" text NOT NULL,
	"authors" text,
	"abstract" text,
	"file_path" text,
	"ingest_status" "ingest_status" DEFAULT 'pending' NOT NULL,
	"ingest_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chunks" ADD CONSTRAINT "chunks_paper_id_papers_id_fk" FOREIGN KEY ("paper_id") REFERENCES "public"."papers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chunks_paper_id_idx" ON "chunks" USING btree ("paper_id");--> statement-breakpoint
CREATE UNIQUE INDEX "papers_arxiv_id_unique" ON "papers" USING btree ("arxiv_id");