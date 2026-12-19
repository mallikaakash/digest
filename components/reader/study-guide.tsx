"use client";
import { Formatted } from "./notebook";
import { useEffect, useState, useRef } from "react";
import { localFetch, requestJson } from "@/components/api";
import type { Entry } from "@/lib/study/guide";
import type { ChatAssistantMessage, ChatCitation } from "@/lib/chat/types";
import styles from "./paper-chat-panel.module.css";
export function StudyGuide({
  id,
  expanded,
  jump,
  ask,
}: {
  id: string;
  expanded: boolean;
  jump: (c: ChatCitation) => void;
  ask: (s: string) => void;
}) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const stop = useRef(false);
  const path = "papers/" + id + "/guide";
  useEffect(() => {
    let active = true;
    localFetch("/api/v1/" + path)
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (active) setEntries(data);
      })
      .catch(() => {
        if (active) setError("Reload to try the guide again.");
      });
    return () => {
      active = false;
      stop.current = true;
    };
  }, [path]);
  async function generate(todo: Entry[]) {
    setError("");
    stop.current = false;
    try {
      for (const [index, e] of todo.entries()) {
        if (stop.current) break;
        setBusy("Explaining " + (index + 1) + " of " + todo.length);
        const detail = await requestJson<ChatAssistantMessage>(path, { key: e.key });
        setEntries((old) => old.map((row) => (row.key === e.key ? { ...row, detail } : row)));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to explain this section.");
    } finally {
      setBusy("");
    }
  }
  if (!entries.length) return <p>{error || "Preparing study guide…"}</p>;
  if (entries[0].title === "metadata")
    return <p>Only metadata is available. Upload a searchable PDF for a study guide.</p>;
  const pending = entries.filter((e) => !e.detail);
  const focus = entries.filter((e) => e.priority === "Focus");
  const overview = focus.length ? focus : entries;
  function source(c: ChatCitation) {
    return (
      <button
        key={c.chunkId}
        className={styles.citationChip}
        title={c.quote}
        onClick={() => jump(c)}
      >
        {c.page ? "p. " + c.page : "Source"} ↗
      </button>
    );
  }
  return (
    <details className={styles.guide} open={expanded}>
      <summary>Study guide · {entries.length} sections</summary>
      <small>Key passages · extracted locally</small>
      {[...new Set([overview[0], overview.at(-1)!])].map((e) => (
        <p key={e.key}>
          {e.excerpt.quote} {source(e.excerpt)}
        </p>
      ))}
      <button
        onClick={() =>
          ask("What is the main claim, what evidence supports it, and where might it fail?")
        }
      >
        Ask about the evidence →
      </button>
      {pending.length > 0 && (
        <p>
          <small>
            Detailed explanations send selected passages to your configured model, one request per
            section.
          </small>
          <br />
          {busy ? (
            <button
              onClick={() => {
                stop.current = true;
              }}
            >
              {busy} · Stop after this section
            </button>
          ) : (
            <button onClick={() => generate(pending)}>
              Explain remaining sections ({pending.length})
            </button>
          )}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {entries.map((e, i) => (
        <details key={e.key}>
          <summary>
            {i + 1}. {e.title} <small>{e.priority}</small>
          </summary>
          {e.detail ? <Formatted text={e.detail.content} /> : <p>{e.excerpt.quote}</p>}
          {(e.detail?.citations || [e.excerpt]).map(source)}{" "}
          {!e.detail && (
            <button disabled={!!busy} onClick={() => generate([e])}>
              Explain section
            </button>
          )}
        </details>
      ))}
    </details>
  );
}
