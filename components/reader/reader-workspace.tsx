"use client";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import type { ChatCitation } from "@/lib/chat/types";
import type { Mark } from "@/lib/annotations";
import type { IngestStatus } from "@/lib/papers/types";
import { requestJson } from "@/components/api";
import { PdfViewer } from "./pdf-viewer";
import { PaperChatPanel, type ChatMessage } from "./paper-chat-panel";
import { Quiz } from "./quiz";
import { StudyGoalsPanel } from "./study-goals-panel";
import s from "./reader-workspace.module.css";

type Paper = { id: string; title: string; status: IngestStatus; marks: Mark[] };
type Props = { initial: string; papers: Paper[]; session?: string; history: ChatMessage[] };
type Change = { before?: Mark; after?: Mark };
export function ReaderWorkspace({ initial, papers, session, history }: Props) {
  const router = useRouter();
  const [id, setId] = useState(initial);
  const paper = papers.find((p) => p.id === id)!;
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState("Chat");
  const [hidden, hide] = useState(false);
  const [size, resize] = useState(365);
  const [prompt, ask] = useState<{ text: string }>();
  const [all, setAll] = useState<Record<string, Mark[]>>(() =>
    Object.fromEntries(papers.map((p) => [p.id, p.marks])),
  );
  const marks = all[id];
  const undo = useRef<Record<string, Change[]>>({});
  const redo = useRef<Record<string, Change[]>>({});
  const [saving, save] = useState(0);
  const [error, setError] = useState("");
  const [indexing, index] = useState(false);
  const ready = paper.status === "ready";
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    if (!saving) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving]);
  function change({ before, after }: Change) {
    const mark = (after || before)!;
    const update = (value?: Mark) =>
      setAll((prev) => ({
        ...prev,
        [id]: [...prev[id].filter((m) => m.id !== mark.id), ...(value ? [value] : [])],
      }));
    update(after);
    save((n) => n + 1);
    queue.current = queue.current.then(async () => {
      try {
        await requestJson(
          "papers/" + id + "/annotations" + (after ? "" : "?id=" + mark.id),
          after,
          after ? "PUT" : "DELETE",
        );
      } catch (e) {
        update(before);
        undo.current[id] = [];
        redo.current[id] = [];
        setError("Change could not be saved. " + (e instanceof Error ? e.message : "Try again."));
      } finally {
        save((n) => n - 1);
      }
    });
  }
  function edit(before?: Mark, after?: Mark) {
    const stack = (undo.current[id] ??= []);
    stack.push({ before, after });
    if (stack.length > 100) stack.shift();
    redo.current[id] = [];
    change({ before, after });
  }
  function step(back: boolean) {
    const item = (back ? undo : redo).current[id]?.pop();
    if (!item) return;
    ((back ? redo : undo).current[id] ??= []).push(item);
    change(back ? { before: item.after, after: item.before } : item);
    setPage((item.after || item.before)!.page);
  }
  function jump(c: ChatCitation) {
    setId(c.paperId);
    setPage(c.page || 1);
    document.getElementById("pdf-viewer-anchor")?.scrollIntoView({ block: "nearest" });
  }
  function open(name: string) {
    hide(false);
    setTab(name);
  }
  async function ingest() {
    index(true);
    setError("");
    try {
      await requestJson("papers/" + id + "/ingest");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Indexing failed");
    } finally {
      index(false);
    }
  }
  return (
    <div
      className={s.workspace}
      style={{ "--side": size + "px" } as React.CSSProperties}
      data-hidden={hidden}
    >
      <div className={s.pdfColumn} id="pdf-viewer-anchor">
        <div className={s.bar}>
          {session && (
            <select
              aria-label="Active paper"
              value={id}
              onChange={(e) => {
                setId(e.target.value);
                setPage(1);
              }}
            >
              {papers.map((p, i) => (
                <option value={p.id} key={p.id}>
                  {i + 1}. {p.title}
                </option>
              ))}
            </select>
          )}
          {!ready && (
            <button onClick={ingest} disabled={indexing}>
              {indexing ? "Indexing…" : "Index for AI"}
            </button>
          )}
          <small role="status">{saving ? "Saving…" : "Saved locally"}</small>
          <button onClick={() => hide(!hidden)}>
            {hidden ? "Show study tools" : "Hide study tools"}
          </button>
        </div>
        {error && (
          <div role="alert">
            {error} <button onClick={() => setError("")}>Dismiss</button>
          </div>
        )}
        <PdfViewer
          ready={ready}
          key={id}
          paperId={id}
          pageNumber={page}
          go={setPage}
          marks={marks}
          edit={edit}
          undo={() => step(true)}
          redo={() => step(false)}
          canUndo={!!undo.current[id]?.length}
          canRedo={!!redo.current[id]?.length}
          ask={(text) => {
            open("Chat");
            ask({ text });
          }}
        />
      </div>
      <input
        hidden={hidden}
        aria-label="Study panel width"
        className={s.resize}
        type="range"
        min={320}
        max={650}
        value={size}
        onChange={(e) => resize(+e.target.value)}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.buttons) resize(Math.max(320, Math.min(650, innerWidth - e.clientX)));
        }}
      />
      <aside hidden={hidden} className={s.side}>
        <nav>
          {["Chat", "Notes", "Goals", "Quiz"].map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => open(t)}>
              {t}
            </button>
          ))}
        </nav>
        {!ready && tab !== "Notes" && (
          <p>
            Read and annotate now. Index this paper to use AI tools.{" "}
            <a href="/settings">Model settings</a>
          </p>
        )}
        <div hidden={tab !== "Chat"} className={s.pane}>
          <PaperChatPanel
            paperId={id}
            enabled={ready}
            onCitationClick={jump}
            prompt={prompt}
            session={session}
            papers={papers}
            history={history}
          />
        </div>
        <div className={s.pane} hidden={tab !== "Notes"}>
          <h3>Notes and highlights</h3>
          {!marks.length && (
            <p>Select text to highlight or comment. Use Note to pin a thought anywhere on the canvas.</p>
          )}
          {marks.map((m) => (
            <article key={m.id}>
              <button
                onClick={() =>
                  jump({ paperId: id, page: m.page, chunkId: "", section: null, quote: m.quote })
                }
              >
                {m.kind} · p. {m.page}
              </button>
              <p>{m.quote}</p>
              <p>{m.text}</p>
              <button
                onClick={() => {
                  const text = window.prompt("Note", m.text);
                  if (text?.trim()) edit(m, { ...m, text });
                }}
              >
                {m.text ? "Edit" : "Add note"}
              </button>
              <button onClick={() => edit(m)}>Delete</button>
            </article>
          ))}
        </div>
        <div className={s.pane} hidden={tab !== "Goals"}>
          <StudyGoalsPanel key={id} enabled={ready} paperId={id} />
        </div>
        <div className={s.pane} hidden={tab !== "Quiz"}>
          {ready && <Quiz key={id} id={id} jump={jump} />}
        </div>
      </aside>
    </div>
  );
}
