import { randomUUID } from "node:crypto";

import { getDb } from "@/db";
import type { ChatCitation } from "@/lib/chat/types";

export function persistThreadMessages(
  threadId: string,
  userContent: string,
  assistantContent: string,
  citations: ChatCitation[],
): void {
  const db = getDb();
  const insert = db.prepare(
    `INSERT INTO messages (id, thread_id, role, content, citations) VALUES (?, ?, ?, ?, ?)`,
  );
  const run = db.transaction(() => {
    insert.run(randomUUID(), threadId, "user", userContent, "[]");
    insert.run(
      randomUUID(),
      threadId,
      "assistant",
      assistantContent,
      JSON.stringify(citations),
    );
  });
  run();
}