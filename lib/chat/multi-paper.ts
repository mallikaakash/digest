import { inArray } from "drizzle-orm";

import { getDb } from "@/db";
import { messages } from "@/db/schema/chat";
import { papers } from "@/db/schema/papers";
import { retrieveChunksForPapers } from "@/lib/chat/retrieve-chunks";
import type { ChatAssistantMessage, ChatCitation } from "@/lib/chat/types";
import { verbatimQuoteFromChunk } from "@/lib/chat/quotes";
import { getSessionPaperIds } from "@/lib/chat/sessions";
import { completeChatJson, type ChatMessage } from "@/lib/llm/complete-chat";
import { requireChatLlmConfig } from "@/lib/llm/config";
import { getEffectiveLlmSettings } from "@/lib/settings/effective";

export type MultiPaperMessageResult =
  | { ok: true; message: ChatAssistantMessage }
  | { ok: false; reason: "session_not_found" | "invalid_message" };

export async function runMultiPaperSessionMessage(
  sessionId: string,
  userMessage: string,
  fetchImpl?: typeof fetch,
): Promise<MultiPaperMessageResult> {
  const trimmed = userMessage.trim();
  if (!trimmed) {
    return { ok: false, reason: "invalid_message" };
  }

  const paperIds = await getSessionPaperIds(sessionId);
  if (!paperIds || paperIds.length === 0) {
    return { ok: false, reason: "session_not_found" };
  }

  const db = getDb();
  const paperRows = await db
    .select({ id: papers.id, title: papers.title })
    .from(papers)
    .where(inArray(papers.id, paperIds));

  const config = requireChatLlmConfig(await getEffectiveLlmSettings());
  const retrieved = await retrieveChunksForPapers(paperIds, trimmed);
  if (retrieved.length === 0) {
    return {
      ok: true,
      message: {
        content: "I could not find relevant passages in these papers for your question.",
        citations: [],
      },
    };
  }

  const contextBlock = retrieved
    .map(
      (chunk, index) =>
        `[${index + 1}] paperId=${chunk.paperId} chunkId=${chunk.id}\npage=${chunk.page ?? "?"}\nsection=${chunk.section ?? ""}\n${chunk.content}`,
    )
    .join("\n\n");

  const titles = paperRows.map((paper) => `${paper.id}: ${paper.title}`).join("\n");

  const systemPrompt = `You are a study tutor comparing up to three research papers.
Use only the provided chunks. Respond in JSON with keys:
- content: string (assistant reply in markdown)
- citedChunkIds: string[] (chunkId values you relied on; include ids from multiple papers when the answer compares them)

If unsure, say so briefly and cite the closest chunks you used.`;

  const messagesForLlm: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: `Papers:\n${titles}\n\nChunks:\n${contextBlock}\n\nQuestion: ${trimmed}`,
    },
  ];

  const llm = await completeChatJson(config, messagesForLlm, fetchImpl);
  const byId = new Map(retrieved.map((chunk) => [chunk.id, chunk]));

  let citedIds =
    llm.citedChunkIds.length > 0
      ? llm.citedChunkIds.filter((id) => byId.has(id))
      : retrieved.slice(0, 2).map((chunk) => chunk.id);

  const paperIdsInCites = new Set(citedIds.map((id) => byId.get(id)!.paperId));
  if (paperIds.length > 1 && paperIdsInCites.size < 2) {
    const perPaper = new Map<string, string>();
    for (const chunk of retrieved) {
      if (!perPaper.has(chunk.paperId)) {
        perPaper.set(chunk.paperId, chunk.id);
      }
    }
    citedIds = [...new Set([...citedIds, ...perPaper.values()])];
  }

  const citations: ChatCitation[] = citedIds.map((chunkId) => {
    const chunk = byId.get(chunkId)!;
    return {
      paperId: chunk.paperId,
      chunkId,
      quote: verbatimQuoteFromChunk(chunk.content, trimmed),
      page: chunk.page,
      section: chunk.section,
    };
  });

  const assistantMessage: ChatAssistantMessage = {
    content: llm.content,
    citations,
  };

  await db.insert(messages).values([
    { threadId: sessionId, role: "user", content: trimmed, citations: [] },
    { threadId: sessionId, role: "assistant", content: assistantMessage.content, citations },
  ]);

  return { ok: true, message: assistantMessage };
}