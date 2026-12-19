"use client";
import { PaperStack } from "@/components/app-header";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import type { LibraryPaper } from "@/lib/papers/list";
import { IngestBadge } from "@/components/library/ingest-badge";
import { requestJson } from "@/components/api";
import s from "./library.module.css";

type Hit = { paperId: string; snippet: string };
export function Library({ papers }: { papers: LibraryPaper[] }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [restore, setRestore] = useState(false);
  const [upload, setUpload] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [searchStatus, setSearchStatus] = useState("");
  const [selected, select] = useState<string[]>([]);
  const q = query.trim().toLowerCase();
  useEffect(() => {
    setHits([]);
    setSearchStatus("");
    if (!q) return;
    const controller = new AbortController();
    setSearchStatus("Searching passages…");
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/v1/search?q=" + encodeURIComponent(q), {
          signal: controller.signal,
        });
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!controller.signal.aborted) {
          setHits(data.results);
          setSearchStatus("");
        }
      } catch {
        if (!controller.signal.aborted)
          setSearchStatus("Passage search unavailable. Showing title matches.");
      }
    }, 300);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [q, papers]);
  const direct = papers.filter((p) =>
    (p.title + " " + (p.arxivId || "")).toLowerCase().includes(q),
  );
  const visible = [
    ...new Set([...direct, ...hits.flatMap((h) => papers.filter((p) => p.id === h.paperId))]),
  ];
  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      router.refresh();
      setBusy("");
    }
  }
  async function ingest(id: string) {
    setBusy("Indexing paper…");
    try {
      await requestJson("papers/" + id + "/ingest");
    } catch (e) {
      throw Error(
        "Paper saved. You can read it now and retry indexing later. " +
          (e instanceof Error ? e.message : ""),
      );
    }
  }
  return (
    <>
      <div className={s.titleRow}>
        <h1>
          Library <span className={s.count}>{papers.length}</span>
        </h1>
        <button
          className="primary"
          disabled={!!busy}
          onClick={() => {
            setError("");
            dialog.current?.showModal();
          }}
        >
          + Add paper
        </button>
      </div>
      <dialog
        ref={dialog}
        className={s.dialog}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = new FormData(form);
            void run("Importing paper…", async () => {
              if (restore) {
                const files = new FormData();
                for (const f of data.getAll("revision"))
                  if (f instanceof File) files.set(f.name, f);
                const { id } = await requestJson<{ id: string }>("restore", files);
                dialog.current?.close();
                router.push("/papers/" + id);
                return;
              }
              const value = String(data.get("arxivId")).trim();
              const payload = upload
                ? data
                : /^(?:https?:\/\/|10\.\d{4,9}\/)/i.test(value)
                  ? { url: value }
                  : { arxivId: value };
              const { id } = await requestJson<{ id: string }>("papers", payload);
              dialog.current?.close();
              form.reset();
              setQuery("");
              router.refresh();
              if (
                data.has("index") &&
                !papers.some((p) => p.id === id && p.ingestStatus === "ready")
              )
                await ingest(id);
            });
          }}
        >
          <div className={s.row}>
            <h2>Add paper</h2>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => {
                dialog.current?.close();
                setError("");
              }}
            >
              Cancel
            </button>
          </div>
          <div className={s.row}>
            {["Import link", "Upload PDF", "Restore index"].map((x, i) => (
              <button
                type="button"
                key={x}
                aria-pressed={restore ? i === 2 : upload === !!i}
                onClick={() => {
                  setRestore(i === 2);
                  setUpload(i === 1);
                  setError("");
                }}
              >
                {x}
              </button>
            ))}
          </div>
          {restore ? (
            <label>
              Select manifest.json, blocks.jsonl and claims.json from the same GitHub revision.
              Restores source text and analysis only.
              <input type="file" name="revision" multiple required accept=".json,.jsonl" />
            </label>
          ) : upload ? (
            <>
              <label>
                PDF file or saved HTML / XML
                <input
                  required
                  type="file"
                  name="file"
                  accept=".pdf,application/pdf,.html,.htm,.xml"
                />
              </label>
              <label>
                Title (optional)
                <input name="title" placeholder="Use filename" />
              </label>
            </>
          ) : (
            <label>
              arXiv ID, DOI, Hugging Face paper, PDF or article URL
              <input
                name="arxivId"
                required
                placeholder="https://huggingface.co/papers/1706.03762"
              />
            </label>
          )}
          {!restore && (
            <>
              <label>
                <input name="index" type="checkbox" defaultChecked /> Index for search and AI study
                tools
              </label>
              <small>
                Built-in indexing runs offline. If you selected remote embeddings, indexing sends
                text to that provider.
              </small>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={!!busy}>
            {busy || (restore ? "Restore index" : "Import paper")}
          </button>
        </form>
      </dialog>
      {papers.length > 0 && (
        <div className={s.row}>
          <input
            className={s.search}
            aria-label="Search library"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search titles, arXiv IDs and indexed passages"
          />
          {selected.length > 0 && <button onClick={() => select([])}>Clear</button>}
          <button
            disabled={!!busy || selected.length < 2}
            onClick={() =>
              void run("Opening chat…", async () => {
                const { sessionId } = await requestJson<{ sessionId: string }>("chat/sessions", {
                  paperIds: selected,
                });
                router.push("/papers/" + selected[0] + "?session=" + sessionId);
              })
            }
          >
            Compare ({selected.length}/3)
          </button>
        </div>
      )}
      <p className={s.meta} role="status">
        {busy ||
          searchStatus ||
          (papers.length ? "Select two or three ready papers to compare them in chat." : "")}
      </p>
      {error && !dialog.current?.open && (
        <p role="alert">
          {error} <Link href="/settings">Check settings</Link>
        </p>
      )}
      {!papers.length ? (
        <div className={s.empty}>
          <PaperStack />
          <strong>No papers yet</strong>
          <p>
            Choose Add paper to upload a PDF or paste a paper or article link. You can read and
            annotate offline.
          </p>
          <Link href="/settings">Connect a model for chat and quizzes →</Link>
        </div>
      ) : !visible.length && !searchStatus ? (
        <p>No matching papers.</p>
      ) : null}
      {visible.map((p) => {
        const snippet = hits.find((h) => h.paperId === p.id)?.snippet;
        return (
          <article key={p.id} className={s.paper}>
            <input
              type="checkbox"
              aria-label={"Compare " + p.title}
              checked={selected.includes(p.id)}
              disabled={
                p.ingestStatus !== "ready" || (!selected.includes(p.id) && selected.length >= 3)
              }
              onChange={(e) =>
                select(
                  e.target.checked ? [...selected, p.id] : selected.filter((id) => id !== p.id),
                )
              }
            />
            <Link href={"/papers/" + p.id}>
              <h2 data-testid="paper-card-title" className={s.cardTitle}>
                {p.title}
              </h2>
              <small>
                {p.sourceUrl
                  ? new URL(p.sourceUrl).hostname
                  : p.arxivId
                    ? "arXiv · " + p.arxivId
                    : "PDF upload"}{" "}
                ·{" "}
                {p.updatedAt.toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" })}
              </small>
              {snippet && <p>{snippet}</p>}
            </Link>
            <IngestBadge status={p.ingestStatus} />
            {p.ingestStatus === "ready" ? (
              <button disabled={!!busy} onClick={() => void run("Reindexing…", () => ingest(p.id))}>
                Reindex
              </button>
            ) : (
              <button
                disabled={!!busy}
                onClick={() => void run("Indexing paper…", () => ingest(p.id))}
              >
                {p.ingestStatus === "pending" ? "Index paper" : "Retry indexing"}
              </button>
            )}
          </article>
        );
      })}
    </>
  );
}
