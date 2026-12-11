"use client";

import { FormEvent, useState } from "react";

import type { ChatCitation } from "@/lib/chat/types";

import styles from "./paper-chat-panel.module.css";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  citations?: ChatCitation[];
};

type PaperChatPanelProps = {
  paperId: string;
  enabled: boolean;
  onCitationClick: (citation: ChatCitation) => void;
};

export function PaperChatPanel({ paperId, enabled, onCitationClick }: PaperChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      const response = await fetch(`/api/v1/papers/${paperId}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const body = (await response.json()) as {
        content?: string;
        citations?: ChatCitation[];
        error?: { message: string };
      };

      if (!response.ok) {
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
      setError("Chat request failed");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className={styles.panel} aria-label="Paper chat" data-testid="paper-chat-panel">
      <header className={styles.header}>
        <h2>Study chat</h2>
        <p>Answers cite passages from this PDF.</p>
      </header>

      <div className={styles.messages} data-testid="chat-message-list">
        {messages.length === 0 ? (
          <p className={styles.empty}>Ask a question about methods, claims, or definitions.</p>
        ) : (
          messages.map((message, index) => (
            <article
              key={`${message.role}-${index}`}
              className={message.role === "user" ? styles.userMessage : styles.assistantMessage}
              data-testid={message.role === "assistant" ? "chat-message-assistant" : "chat-message-user"}
            >
              <p className={styles.messageBody}>{message.content}</p>
              {message.citations && message.citations.length > 0 ? (
                <div className={styles.citationRow}>
                  {message.citations.map((citation) => (
                    <button
                      key={citation.chunkId}
                      type="button"
                      className={styles.citationChip}
                      data-testid="citation-chip"
                      onClick={() => onCitationClick(citation)}
                    >
                      {citation.page ? `p.${citation.page}` : "cite"} · {citation.quote.slice(0, 72)}
                    </button>
                  ))}
                </div>
              ) : null}
            </article>
          ))
        )}
      </div>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <form className={styles.composer} onSubmit={sendMessage}>
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={enabled ? "Ask about this paper…" : "Ingest must finish before chat"}
          disabled={!enabled || sending}
          rows={3}
          data-testid="chat-composer-input"
        />
        <button type="submit" disabled={!enabled || sending || draft.trim().length === 0} data-testid="chat-send">
          Send
        </button>
      </form>
    </section>
  );
}