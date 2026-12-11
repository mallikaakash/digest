-- Papers live in SQLite (US-021); Postgres rows reference paper UUIDs without FK.
ALTER TABLE "chat_thread_papers" DROP CONSTRAINT IF EXISTS "chat_thread_papers_paper_id_papers_id_fk";--> statement-breakpoint
ALTER TABLE "quizzes" DROP CONSTRAINT IF EXISTS "quizzes_paper_id_papers_id_fk";--> statement-breakpoint
ALTER TABLE "study_goals" DROP CONSTRAINT IF EXISTS "study_goals_paper_id_papers_id_fk";