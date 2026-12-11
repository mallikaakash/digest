CREATE TABLE "settings" (
	"id" text PRIMARY KEY NOT NULL,
	"llm_provider" text DEFAULT 'openai_compatible' NOT NULL,
	"chat_model" text,
	"chat_base_url" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
