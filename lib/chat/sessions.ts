import { eq, inArray } from "drizzle-orm";

import { getDb } from "@/db";
import { chatThreadPapers, chatThreads } from "@/db/schema/chat";
import { papers } from "@/db/schema/papers";

export const MULTI_PAPER_MIN = 2;
export const MULTI_PAPER_MAX = 3;

export type CreateSessionResult =
  | { ok: true; sessionId: string; paperIds: string[] }
  | {
      ok: false;
      reason: "invalid_paper_ids" | "too_few_papers" | "too_many_papers" | "papers_not_ready";
    };

export async function createMultiPaperSession(paperIds: string[]): Promise<CreateSessionResult> {
  const unique = [...new Set(paperIds)];
  if (unique.length !== paperIds.length || unique.some((id) => !id)) {
    return { ok: false, reason: "invalid_paper_ids" };
  }
  if (unique.length < MULTI_PAPER_MIN) {
    return { ok: false, reason: "too_few_papers" };
  }
  if (unique.length > MULTI_PAPER_MAX) {
    return { ok: false, reason: "too_many_papers" };
  }

  const db = getDb();
  const rows = await db
    .select({ id: papers.id, ingestStatus: papers.ingestStatus })
    .from(papers)
    .where(inArray(papers.id, unique));

  if (rows.length !== unique.length) {
    return { ok: false, reason: "invalid_paper_ids" };
  }
  if (rows.some((row) => row.ingestStatus !== "ready")) {
    return { ok: false, reason: "papers_not_ready" };
  }

  const [thread] = await db.insert(chatThreads).values({}).returning();
  await db.insert(chatThreadPapers).values(
    unique.map((paperId) => ({
      threadId: thread.id,
      paperId,
    })),
  );

  return { ok: true, sessionId: thread.id, paperIds: unique };
}

export async function getSessionPaperIds(sessionId: string): Promise<string[] | null> {
  const db = getDb();
  const [thread] = await db.select().from(chatThreads).where(eq(chatThreads.id, sessionId)).limit(1);
  if (!thread) {
    return null;
  }
  const rows = await db
    .select({ paperId: chatThreadPapers.paperId })
    .from(chatThreadPapers)
    .where(eq(chatThreadPapers.threadId, sessionId));
  return rows.map((row) => row.paperId);
}