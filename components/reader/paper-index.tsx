"use client";
import Image from "next/image";
import { useState, useEffect } from "react";
import { requestJson } from "@/components/api";
import type { Analysis, Finding, plan } from "@/lib/indexing/analysis";
import type { Source } from "@/lib/indexing/source";
import type { ChatCitation } from "@/lib/chat/types";
import s from "./paper-index.module.css";
type Data = { source: Source; analysis: Analysis | null; estimate: ReturnType<typeof plan> };
export function PaperIndex({ id, jump }: { id: string; jump: (c: ChatCitation) => void }) {
  const [data, set] = useState<Data | null>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const path = "papers/" + id + "/index";
  useEffect(() => {
    let active = true;
    requestJson<Data | null>(path, undefined, "GET")
      .then((r) => {
        if (active) set(r);
      })
      .catch(() => fail("Could not load the paper index."));
    return () => {
      active = false;
    };
  }, [path]);
  if (data === null) return <p>Reindex from the library to build a source map.</p>;
  if (!data) return error ? <p role="alert">{error}</p> : null;
  const { source, analysis: a, estimate: e } = data;
  function item(f: Finding) {
    return (
      <div className={s.finding}>
        {f.text}
        <div>
          {(["stated", "explained", "evidence"] as const).map((k) => {
            const anchor = f[k],
              b = source.blocks.find((r) => r.id === anchor?.id);
            if (!anchor || !b) return null;
            return (
              <button
                key={k}
                title={anchor.quote}
                onClick={() =>
                  jump({
                    paperId: id,
                    chunkId: b.id,
                    quote: anchor.quote,
                    page: null,
                    section: b.section,
                  })
                }
              >
                {k} · {b.location} ↗
              </button>
            );
          })}
        </div>
      </div>
    );
  }
  return (
    <section className={s.index} aria-label="Paper index">
      <small>
        {source.format.toUpperCase()} · {source.blocks.length} blocks ·{" "}
        {source.gaps.length ? "Partial coverage" : "Text indexed"}
      </small>
      {!!source.gaps.length && (
        <details>
          <summary>Coverage gaps ({source.gaps.length})</summary>
          {source.gaps.map((g, i) => (
            <p key={i}>{g}</p>
          ))}
        </details>
      )}
      {a && (
        <>
          <h3>Main contribution</h3>
          {item(a.contribution)}
          <small>
            {a.model} · {a.coverage.length} reading passes · AI review
          </small>
          <h3>Key findings</h3>
          {a.points.map((f, i) => (
            <div key={i}>{item(f)}</div>
          ))}
          <details>
            <summary>Authors’ limitations ({a.limitations.length})</summary>
            {a.limitations.length
              ? a.limitations.map((f, i) => <div key={i}>{item(f)}</div>)
              : "None located in the reviewed text."}
          </details>
          <details>
            <summary>Reviewer questions ({a.questions.length})</summary>
            {a.questions.map((q, i) => (
              <div key={i}>
                {item(q)}
                <p>{q.reason}</p>
                <p>Check · {q.check}</p>
              </div>
            ))}
          </details>
          <details>
            <summary>Reading notes by batch</summary>
            {a.sections.map((f, i) => (
              <div key={i}>{item(f)}</div>
            ))}
          </details>
        </>
      )}
      {a?.fingerprint !== e.fingerprint && (
        <details open={!a}>
          <summary>Analyze the paper</summary>
          {e.model ? (
            <>
              <p>
                Send {source.gaps.length ? "available" : "all"} text to {e.model} at {e.host}. About{" "}
                {e.inputEstimate.toLocaleString()} source tokens plus synthesis and review. Up to{" "}
                {e.calls} calls. Provider charges may apply. Images stay local.
              </p>
              <button
                disabled={busy || e.calls > 81}
                onClick={async () => {
                  wait(true);
                  fail("");
                  try {
                    const analysis = await requestJson<Analysis>(path, {
                      action: "analyze",
                      confirmation: e.fingerprint,
                      partial: !!source.gaps.length,
                    });
                    set({ ...data, analysis });
                  } catch (err) {
                    fail(err instanceof Error ? err.message : "Analysis failed.");
                  } finally {
                    wait(false);
                  }
                }}
              >
                {busy
                  ? "Reading and checking sources…"
                  : e.calls > 81
                    ? "Exceeds 81-call limit"
                    : source.gaps.length
                      ? "Analyze partial text"
                      : "Build paper guide"}
              </button>
            </>
          ) : (
            <a href="/settings">Choose a chat provider for analysis</a>
          )}
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
function Clip({ id, blockId }: { id: string; blockId: string }) {
  const [image, setImage] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  return (
    <div>
      <button
        disabled={busy}
        onClick={async () => {
          if (image) {
            setImage("");
            return;
          }
          setBusy(true);
          setError(false);
          try {
            const r = await requestJson<{ png: string }>("papers/" + id + "/index", {
              action: "clip",
              blockId,
            });
            setImage("data:image/png;base64," + r.png);
          } catch {
            setError(true);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Rendering…" : image ? "Hide excerpt" : "View PDF excerpt"}
      </button>
      {error && <small>Could not verify the local PDF. Reindex it and retry.</small>}
      {image && (
        <a download={"digest-" + blockId + ".png"} href={image}>
          <Image
            alt="Original PDF excerpt"
            unoptimized
            src={image}
            width={900}
            height={600}
            style={{ display: "block", width: "100%", height: "auto" }}
          />
          Save excerpt ↓
        </a>
      )}
    </div>
  );
}
export function SourceReader({
  id,
  target,
  hasPdf,
}: {
  id: string;
  target?: ChatCitation;
  hasPdf: boolean;
}) {
  const [data, set] = useState<Data | null>(),
    [error, fail] = useState("");
  useEffect(() => {
    requestJson<Data | null>("papers/" + id + "/index", undefined, "GET")
      .then(set)
      .catch(() => fail("Could not load source."));
  }, [id]);
  useEffect(() => {
    if (target && data)
      document.getElementById("block-" + target.chunkId)?.scrollIntoView({ block: "center" });
  }, [data, target]);
  return (
    <article className={s.source}>
      {error ||
        (data === null
          ? "Index this paper to read its source."
          : !data
            ? "Opening source…"
            : data.source.blocks.map((b, i) => {
                const quote = target?.chunkId === b.id ? target.quote : "",
                  at = quote ? b.content.indexOf(quote) : -1;
                return (
                  <section key={b.id} id={"block-" + b.id} data-active={target?.chunkId === b.id}>
                    {b.section !== data.source.blocks[i - 1]?.section && <h2>{b.section}</h2>}
                    <small>{b.location}</small>
                    {b.figure && (
                      <Image
                        alt={b.content}
                        unoptimized
                        src={"/api/v1/papers/" + id + "/figures/" + b.figure}
                        width={1000}
                        height={600}
                        style={{
                          display: "block",
                          width: "100%",
                          height: "auto",
                          background: "white",
                        }}
                      />
                    )}
                    <div>
                      {at < 0 ? (
                        b.content
                      ) : (
                        <>
                          {b.content.slice(0, at)}
                          <mark>{quote}</mark>
                          {b.content.slice(at + quote.length)}
                        </>
                      )}
                    </div>
                    {hasPdf && data.source.format === "pdf" && b.rect && (
                      <Clip id={id} blockId={b.id} />
                    )}
                    {b.references.map((ref, j) => {
                      const match = data.source.blocks.find((r) => r.labels.includes(ref));
                      return match ? (
                        <button
                          key={j}
                          onClick={() =>
                            document
                              .getElementById("block-" + match.id)
                              ?.scrollIntoView({ block: "center" })
                          }
                        >
                          {ref} ↗
                        </button>
                      ) : null;
                    })}
                  </section>
                );
              }))}
    </article>
  );
}
