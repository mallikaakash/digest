import { randomUUID } from "node:crypto";

import { getDb } from "@/db";
import { findPapersByIds } from "@/lib/papers/repository";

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

  const rows = findPapersByIds(unique);

  if (rows.length !== unique.length) {
    return { ok: false, reason: "invalid_paper_ids" };
  }
  if (rows.some((row) => row.ingestStatus !== "ready")) {
    return { ok: false, reason: "papers_not_ready" };
  }

  const db = getDb();
  const threadId = randomUUID();
  db.prepare("INSERT INTO chat_threads (id) VALUES (?)").run(threadId);
  const insertLink = db.prepare(
    "INSERT INTO chat_thread_papers (thread_id, paper_id) VALUES (?, ?)",
  );
  const linkPapers = db.transaction((ids: string[]) => {
    for (const paperId of ids) {
      insertLink.run(threadId, paperId);
    }
  });
  linkPapers(unique);

  return { ok: true, sessionId: threadId, paperIds: unique };
}

export async function getSessionPaperIds(sessionId: string): Promise<string[] | null> {
  const db = getDb();
  const thread = db
    .prepare("SELECT id FROM chat_threads WHERE id = ?")
    .get(sessionId) as { id: string } | undefined;
  if (!thread) {
    return null;
  }
  const rows = db
    .prepare("SELECT paper_id FROM chat_thread_papers WHERE thread_id = ?")
    .all(sessionId) as Array<{ paper_id: string }>;
  return rows.map((row) => row.paper_id);
}

export function clearChatTables(): void {
  const db = getDb();
  db.prepare("DELETE FROM messages").run();
  db.prepare("DELETE FROM chat_thread_papers").run();
  db.prepare("DELETE FROM chat_threads").run();
}