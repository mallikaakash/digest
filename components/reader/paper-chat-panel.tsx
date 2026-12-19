"use client";

import { FormEvent, useState, useEffect, useRef } from "react";

import type { ChatCitation } from "@/lib/chat/types";

import { localFetch } from "@/components/api";
import { Formatted } from "./notebook";
import { VisualIndex } from "./visual-index";
import { PaperIndex } from "./paper-index";
import { StudyGuide } from "./study-guide";
import styles from "./paper-chat-panel.module.css";

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  citations?: ChatCitation[];
};

type PaperChatPanelProps = {
  hasPdf: boolean;
  page: number;
  recall?: import("@/lib/annotations").Mark;
  onRecall: (m: import("@/lib/annotations").Mark) => void;
  paperId: string;
  prompt?: { text: string };
  session?: string;
  papers: { id: string; title: string }[];
  history: ChatMessage[];
  enabled: boolean;
  onCitationClick: (citation: ChatCitation) => void;
};

export function PaperChatPanel({
  page,
  hasPdf,
  recall,
  onRecall,
  paperId,
  enabled,
  onCitationClick,
  prompt,
  session,
  papers,
  history,
}: PaperChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(history);
  const [vision, setVision] = useState(false);
  const [revision, setRevision] = useState(0);
  const [research, setResearch] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const input = useRef<HTMLTextAreaElement>(null);
  const initialMessages = useRef(history);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (prompt) {
      setDraft(prompt.text);
      input.current?.focus();
    }
  }, [prompt]);
  useEffect(() => {
    const el = log.current;
    if (!el || (messages === initialMessages.current && (recall || !messages.length))) return;
    const answer = el.lastElementChild;
    if (messages.at(-1)?.role === "assistant" && answer) {
      el.scrollTop += answer.getBoundingClientRect().top - el.getBoundingClientRect().top - 14;
    } else el.scrollTop = el.scrollHeight;
  }, [messages, sending, recall]);
  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending || !enabled) {
      return;
    }

    setSending(true);
    setError(null);
    setMessages((current) => [...current, { role: "user", content: text }]);
    setDraft("");

    try {
      const response = await localFetch(
        session ? `/api/v1/chat/sessions/${session}/messages` : `/api/v1/papers/${paperId}/chat`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            message: text,
            research,
            visionPage: vision && !session ? page : undefined,
          }),
        },
      );
      const body = (await response.json()) as {
        content?: string;
        citations?: ChatCitation[];
        error?: { message: string };
      };

      if (!response.ok) {
        setDraft(text);
        setError(body.error?.message ?? "Chat request failed");
        return;
      }

      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: body.content ?? "",
          citations: body.citations ?? [],
        },
      ]);
    } catch {
      setDraft(text);
      setError("Chat request failed");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className={styles.panel} aria-label="Paper chat" data-testid="paper-chat-panel">
      <header className={styles.header}>
        <h2>{session ? "Compare papers" : "Study chat"}</h2>
        {session &&
          papers.map((p, i) => (
            <p key={p.id}>
              {i + 1}. {p.title}
            </p>
          ))}
        <p>Check AI answers against the cited passages.</p>
      </header>

      <div ref={log} className={styles.messages} data-testid="chat-message-list">
        {recall && (
          <details className={styles.guide}>
            <summary>What did you mark on page {recall.page}?</summary>
            <p>{recall.quote}</p>
            <button onClick={() => onRecall(recall)}>Return to highlight ↗</button>
          </details>
        )}
        {enabled && !session && (
          <>
            <PaperIndex key={paperId} id={paperId} jump={onCitationClick} />
            {hasPdf && (
              <VisualIndex key={paperId} id={paperId} done={() => setRevision((n) => n + 1)} />
            )}
            <StudyGuide
              key={revision}
              id={paperId}
              expanded={!messages.length}
              jump={onCitationClick}
              ask={(q) => {
                setDraft(q);
                input.current?.focus();
              }}
            />
          </>
        )}
        {messages.length === 0 && session ? (
          <p className={styles.empty}>Ask a question about methods, claims, or definitions.</p>
        ) : (
          messages.map((message, index) => (
            <article
              key={`${message.role}-${index}`}
              className={message.role === "user" ? styles.userMessage : styles.assistantMessage}
              data-testid={
                message.role === "assistant" ? "chat-message-assistant" : "chat-message-user"
              }
            >
              {message.role === "assistant" ? (
                <Formatted text={message.content} />
              ) : (
                <p className={styles.messageBody}>{message.content}</p>
              )}
              {message.citations && message.citations.length > 0 ? (
                <div className={styles.citationRow}>
                  {[
                    ...new Map(
                      message.citations.map((c) => [c.paperId + ":" + (c.page ?? c.chunkId), c]),
                    ).values(),
                  ].map((citation) => (
                    <button
                      key={citation.chunkId}
                      title={citation.quote}
                      type="button"
                      className={styles.citationChip}
                      data-testid="citation-chip"
                      onClick={() => onCitationClick(citation)}
                    >
                      {session && (
                        <strong>
                          Paper {papers.findIndex((p) => p.id === citation.paperId) + 1} ·{" "}
                        </strong>
                      )}
                      {citation.page ? `p. ${citation.page}` : "Source"} ↗
                    </button>
                  ))}
                  <details className={styles.evidence}>
                    <summary>Evidence ({message.citations.length})</summary>
                    {message.citations.map((c) => (
                      <button key={c.chunkId} onClick={() => onCitationClick(c)}>
                        <strong>
                          {session
                            ? "Paper " + (papers.findIndex((p) => p.id === c.paperId) + 1) + " · "
                            : ""}
                          {c.page ? "p. " + c.page : "Source"} {c.section}
                        </strong>
                        <span>{c.quote}</span>
                      </button>
                    ))}
                  </details>
                </div>
              ) : null}
            </article>
          ))
        )}
      </div>

      {sending && (
        <p role="status">
          {vision
            ? "Reading the page image locally…"
            : research
              ? "Checking related passages and limitations…"
              : "Reading passages…"}
        </p>
      )}
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <form className={styles.composer} onSubmit={sendMessage}>
        {!session && (
          <select
            aria-label="Answer source"
            className={styles.answerSource}
            disabled={sending}
            value={vision ? "vision" : research ? "research" : "paper"}
            onChange={(e) => {
              setVision(e.target.value === "vision");
              setResearch(e.target.value === "research");
            }}
          >
            <option value="paper">Paper</option>
            <option value="research">Research</option>
            {hasPdf && <option value="vision">Page {page} · local vision</option>}
          </select>
        )}
        <textarea
          ref={input}
          aria-label="Ask a question"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder={
            enabled
              ? session
                ? "Ask across these papers…"
                : vision
                  ? "Ask about the image on page " + page + "…"
                  : "Ask about this paper…"
              : "Ingest must finish before chat"
          }
          disabled={!enabled || sending}
          rows={2}
          data-testid="chat-composer-input"
        />
        <button
          type="submit"
          disabled={!enabled || sending || draft.trim().length === 0}
          data-testid="chat-send"
        >
          Send
        </button>
      </form>
    </section>
  );
}
