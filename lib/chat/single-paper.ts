import { listPageChunks } from "@/lib/chunks/repository";
import { retrieveChunksForPaper } from "@/lib/chat/retrieve-chunks";
import { findPaperById } from "@/lib/papers/repository";
import type { ChatAssistantMessage, ChatCitation } from "@/lib/chat/types";
import { verbatimQuoteFromChunk } from "@/lib/chat/quotes";
import { completeChatJson, type ChatMessage } from "@/lib/llm/complete-chat";
import { requireChatLlmConfig } from "@/lib/llm/config";
import { getEffectiveLlmSettings } from "@/lib/settings/effective";

export type SinglePaperChatResult =
  | { ok: true; message: ChatAssistantMessage }
  | { ok: false; reason: "paper_not_found" | "paper_not_ready" | "invalid_message" };

export async function runSinglePaperChat(
  paperId: string,
  userMessage: string,
  fetchImpl?: typeof fetch,
  sourcePage?: number,
): Promise<SinglePaperChatResult> {
  const trimmed = userMessage.trim();
  if (!trimmed) {
    return { ok: false, reason: "invalid_message" };
  }

  const paper = findPaperById(paperId);
  if (!paper) {
    return { ok: false, reason: "paper_not_found" };
  }
  if (paper.ingestStatus !== "ready") {
    return { ok: false, reason: "paper_not_ready" };
  }

  const config = requireChatLlmConfig(await getEffectiveLlmSettings());
  const retrieved = sourcePage
    ? listPageChunks(paperId, sourcePage)
    : await retrieveChunksForPaper(paperId, trimmed);
  if (retrieved.length === 0) {
    return {
      ok: true,
      message: {
        content: "I could not find relevant passages in this paper for your question.",
        citations: [],
      },
    };
  }

  const contextBlock = retrieved
    .map(
      (chunk, index) =>
        `[${index + 1}] chunkId=${chunk.id}\npage=${chunk.page ?? "?"}\nsection=${chunk.section ?? ""}\n${chunk.content}`,
    )
    .join("\n\n");

  const systemPrompt = `You are a study tutor answering questions about one research paper.
Use only the provided chunks. Respond in JSON with keys:
- content: string (assistant reply in markdown)
- citedChunkIds: string[] (chunkId values you relied on, from the context)

If unsure, say so briefly and cite the closest chunks you used.`;

  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: `Paper title: ${paper.title}\n\nChunks:\n${contextBlock}\n\nQuestion: ${trimmed}`,
    },
  ];

  const llm = await completeChatJson(config, messages, fetchImpl);
  const byId = new Map(retrieved.map((chunk) => [chunk.id, chunk]));

  const citedIds =
    llm.citedChunkIds.length > 0
      ? llm.citedChunkIds.filter((id) => byId.has(id))
      : retrieved.slice(0, 2).map((chunk) => chunk.id);

  if (!citedIds.length) throw new Error("No valid source returned");
  const citations: ChatCitation[] = citedIds.map((chunkId) => {
    const chunk = byId.get(chunkId)!;
    return {
      paperId,
      chunkId,
      quote: verbatimQuoteFromChunk(chunk.content, trimmed),
      page: chunk.page,
      section: chunk.section,
    };
  });

  return {
    ok: true,
    message: {
      content: llm.content,
      citations,
    },
  };
}
