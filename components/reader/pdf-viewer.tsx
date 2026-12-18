"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { tools, type Tool, type Mark, type Point } from "@/lib/annotations";
import { requestJson } from "@/components/api";
import type { ChatAssistantMessage } from "@/lib/chat/types";
import s from "./pdf-viewer.module.css";
type Props = {
  ready: boolean;
  paperId: string;
  pageNumber: number;
  go: (n: number) => void;
  marks: Mark[];
  edit: (before?: Mark, after?: Mark) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  ask: (text: string) => void;
};
type SelectionInfo = { quote: string; points: Point[] };
const width = 1000;
const extra = 560;
function drawing(m: Mark) {
  const [x, y] = m.points[0],
    [u, v] = m.points.at(-1)!;
  const a = Math.min(x, u),
    b = Math.min(y, v),
    w = Math.abs(x - u),
    h = Math.abs(y - v);
  switch (m.kind) {
    case "Bookmark":
      return null;
    case "Pen":
      return <polyline points={m.points.join(" ")} />;
    case "Box":
      return <rect x={a} y={b} width={w} height={h} />;
    case "Oval":
      return <ellipse cx={a + w / 2} cy={b + h / 2} rx={w / 2} ry={h / 2} />;
    case "Arrow":
      return (
        <>
          <line x1={x} y1={y} x2={u} y2={v} />
          <path
            transform={`translate(${u} ${v}) rotate(${(Math.atan2(v - y, u - x) * 180) / Math.PI})`}
            d="M-14 -7 L0 0 L-14 7"
          />
        </>
      );
    case "Note":
      return <circle cx={x} cy={y} r="11" fill={m.color} />;
    default:
      return m.points.map(([left, top], i) =>
        i % 2 ? null : (
          <rect
            key={i}
            x={left}
            y={top}
            width={m.points[i + 1][0] - left}
            height={m.points[i + 1][1] - top}
            stroke="none"
            fill="var(--highlight)"
            opacity=".44"
          />
        ),
      );
  }
}
export function PdfViewer({
  ready,
  paperId,
  pageNumber,
  go,
  marks,
  edit,
  undo,
  redo,
  canUndo,
  canRedo,
  ask,
}: Props) {
  const fileUrl = "/api/v1/papers/" + paperId + "/file";
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [tool, setTool] = useState<Tool>("Select");
  const [color, setColor] = useState("#225ec5");
  const [fit, setFit] = useState(800);

  const [height, setHeight] = useState(1300);
  const [margin, setMargin] = useState(() => marks.some((m) => m.points.some(([x]) => x > width)));
  const [zoom, setZoom] = useState(margin ? width / (width + extra) : 1);
  const [answer, explain] = useState<ChatAssistantMessage>();
  const [pending, setPending] = useState(false);
  const [failure, fail] = useState("");
  const serial = useRef(0);
  const moving = useRef<{ mark: Mark; origin: Point } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [draft, draw] = useState<Mark>();
  const [selection, select] = useState<SelectionInfo>();
  const [note, setNote] = useState<Mark>();
  const [find, setFind] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (status !== "Found on p. " + pageNumber || loading || !layer.current) return;
    const term = find.toLowerCase().replace(/\s/g, "");
    const spans = Array.from(layer.current.querySelectorAll("span")).filter(
      (span) => !span.children.length,
    );
    const parts = spans.map((span) => span.textContent?.toLowerCase().replace(/\s/g, "") || "");
    const start = parts.join("").indexOf(term);
    if (start < 0) return;
    let offset = 0;
    const matches = spans.filter((_, i) => {
      const left = offset;
      offset += parts[i].length;
      return offset > start && left < start + term.length;
    });
    matches.forEach((el) => el.classList.add(s.match));
    matches[0]?.scrollIntoView({ block: "center", inline: "nearest" });
    return () => matches.forEach((el) => el.classList.remove(s.match));
  }, [find, status, pageNumber, loading]);
  const desk = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const scale = (fit * zoom) / width;
  const full = width + (margin ? extra : 0);
  const here = marks.filter((m) => m.page === pageNumber);
  const bookmark = here.find((m) => m.kind === "Bookmark");
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.target instanceof HTMLElement && e.target.closest("textarea,input,select,[contenteditable]"))
        return;
      if (e.key === "Escape") {
        select(undefined);
        setNote(undefined);
        setTool("Select");
        explain(undefined);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
      if (!pdf || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === "ArrowRight" && pageNumber < pdf.numPages) {
        e.preventDefault();
        go(pageNumber + 1);
      }
      if (e.key === "ArrowLeft" && pageNumber > 1) {
        e.preventDefault();
        go(pageNumber - 1);
      }
    }
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, [pdf, pageNumber, go, undo, redo]);
  useEffect(() => {
    let cancelled = false;
    let destroy: (() => void) | undefined;
    async function load() {
      const js = await import("pdfjs-dist");
      if (cancelled) return;
      js.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const task = js.getDocument(fileUrl);
      destroy = () => void task.destroy();
      const doc = await task.promise;
      if (!cancelled) setPdf(doc);
    }
    load().catch(() => {
      if (!cancelled) setError("Cannot open this PDF. Check the original file.");
    });
    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [fileUrl]);
  useEffect(() => {
    const el = desk.current!;
    const observer = new ResizeObserver(() => setFit(Math.max(200, el.clientWidth - 30)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    serial.current++;
    explain(undefined);
    fail("");
    setPending(false);
    desk.current?.scrollTo(0, 0);
    select(undefined);
    setNote(undefined);
    draw(undefined);
  }, [pageNumber]);
  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    let cancel: (() => void) | undefined;
    async function render(doc: PDFDocumentProxy) {
      setLoading(true);
      setError("");
      const js = await import("pdfjs-dist");
      const page = await doc.getPage(pageNumber);
      if (cancelled) return;
      const unit = page.getViewport({ scale: 1 });
      const factor = width / unit.width;
      const viewport = page.getViewport({ scale: factor });
      const ratio = Math.min(
        3,
        Math.max(1, scale * window.devicePixelRatio),
        Math.sqrt(15000000 / (width * viewport.height)),
      );
      const canvas = document.createElement("canvas");
      canvas.dataset.testid = "pdf-viewer-canvas";
      canvas.width = Math.ceil(width * ratio);
      canvas.height = Math.ceil(viewport.height * ratio);
      const renderTask = page.render({ canvas, viewport, transform: [ratio, 0, 0, ratio, 0, 0] });
      const container = document.createElement("div");
      container.className = s.text;
      container.style.setProperty("--total-scale-factor", String(factor * page.userUnit));
      const text = new js.TextLayer({
        container,
        viewport,
        textContentSource: page.streamTextContent(),
      });
      cancel = () => {
        renderTask.cancel();
        text.cancel();
      };
      await Promise.all([renderTask.promise, text.render()]);
      if (cancelled) return;
      setHeight(viewport.height);
      paper.current?.replaceChildren(canvas);
      layer.current?.replaceChildren(container);
      setLoading(false);
    }
    render(pdf).catch(() => {
      if (!cancelled) setError("Unable to render this page. Try opening the original PDF.");
    });
    return () => {
      cancelled = true;
      cancel?.();
    };
  }, [pdf, pageNumber, scale]);
  useEffect(() => {
    function capture() {
      const sel = window.getSelection();
      const quote = sel?.toString().trim();
      if (
        !sel?.rangeCount ||
        !quote ||
        !layer.current?.contains(sel.anchorNode) ||
        !layer.current.contains(sel.focusNode)
      )
        return;
      const r = surface.current!.getBoundingClientRect();
      const points: Point[] = [];
      for (const box of sel.getRangeAt(0).getClientRects()) {
        if (box.width < 1 || box.height < 1) continue;
        points.push(
          [(box.left - r.left) / scale, (box.top - r.top) / scale],
          [(box.right - r.left) / scale, (box.bottom - r.top) / scale],
        );
      }
      if (points.length) select({ quote, points });
    }
    document.addEventListener("selectionchange", capture);
    return () => document.removeEventListener("selectionchange", capture);
  }, [scale]);
  function create(kind: Mark["kind"], points: Point[], quote = ""): Mark {
    return { id: crypto.randomUUID(), page: pageNumber, kind, points, color, text: "", quote };
  }
  async function clarify() {
    if (!selection) return;
    const current = ++serial.current;
    const quote = selection.quote;
    select(undefined);
    fail("");
    setPending(true);
    explain(undefined);
    try {
      const result = await requestJson<ChatAssistantMessage>("papers/" + paperId + "/chat", {
        message: "Explain this passage briefly in plain language: “" + quote + "”",
        sourcePage: pageNumber,
      });
      if (current === serial.current) {
        if (!result.citations.length) throw Error("No indexed source for this passage.");
        explain(result);
      }
    } catch (e) {
      if (current === serial.current)
        fail(e instanceof Error ? e.message : "Could not explain selection");
    } finally {
      if (current === serial.current) setPending(false);
    }
  }
  function action(kind: "Highlight" | "Comment" | "Ask") {
    if (!selection) return;
    const { quote, points } = selection;
    if (kind === "Ask")
      ask("Explain this passage from page " + pageNumber + " in plain language:\n“" + quote + "”");
    else if (kind === "Comment") setNote(create(kind, points, quote));
    else edit(undefined, create(kind, points, quote));
    select(undefined);
    window.getSelection()?.removeAllRanges();
  }
  function point(e: PointerEvent<SVGSVGElement>): Point {
    const rect = e.currentTarget.getBoundingClientRect();
    return [Math.round((e.clientX - rect.left) / scale), Math.round((e.clientY - rect.top) / scale)];
  }
  function start(e: PointerEvent<SVGSVGElement>) {
    if (tool === "Move") {
      const target = (e.target as Element).closest("g")?.getAttribute("data-id");
      const mark = here.find((m) => m.id === target);
      if (!mark || mark.quote) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      moving.current = { mark, origin: point(e) };
      draw(mark);
      return;
    }
    if (tool === "Select" || tool === "Erase" || !e.isPrimary || e.button !== 0) return;
    const p = point(e);
    const mark = create(tool, [p, p]);
    if (tool === "Note") {
      setNote(mark);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    draw(mark);
  }
  function move(e: PointerEvent<SVGSVGElement>, end = false) {
    if (!draft || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    if (tool === "Move" && moving.current) {
      const { mark, origin } = moving.current;
      const [x, y] = point(e);
      const points = mark.points.map(([a, b]): Point => [
        Math.max(0, Math.min(full, a + x - origin[0])),
        Math.max(0, Math.min(height, b + y - origin[1])),
      ]);
      const updated = { ...mark, points };
      if (end) {
        edit(mark, updated);
        moving.current = null;
        draw(undefined);
      } else draw(updated);
      return;
    }
    const points = draft.kind === "Pen" ? draft.points.slice() : [draft.points[0]];
    points.push(point(e));
    const mark = { ...draft, points };
    if (end) {
      edit(undefined, mark);
      draw(undefined);
    } else draw(mark);
  }
  async function findNext() {
    if (!pdf || !find.trim()) return;
    const needle = find.toLowerCase().replace(/\s/g, "");
    setStatus("Searching…");
    try {
      for (let i = 1; i <= pdf.numPages; i++) {
        const n = ((pageNumber + i - 1) % pdf.numPages) + 1;
        const content = await (await pdf.getPage(n)).getTextContent();
        if (
          content.items
            .map((item) => ("str" in item ? item.str : ""))
            .join("")
            .toLowerCase()
            .replace(/\s/g, "")
            .includes(needle)
        ) {
          go(n);
          setStatus("Found on p. " + n);
          return;
        }
      }
      setStatus("No matches");
    } catch {
      setStatus("Search failed");
    }
  }
  return (
    <section className={s.viewer} data-testid="pdf-viewer-root" aria-label="PDF viewer">
      <div className={s.toolbar}>
        <button aria-label="Previous page" disabled={pageNumber <= 1} onClick={() => go(pageNumber - 1)}>
          ‹
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go(Number(new FormData(e.currentTarget).get("page")));
          }}
        >
          <input
            key={pageNumber}
            aria-label="Page number"
            name="page"
            type="number"
            min={1}
            max={pdf?.numPages || 1}
            required
            defaultValue={pageNumber}
          />{" "}
          / {pdf?.numPages || "…"}
        </form>
        <button
          aria-label="Next page"
          disabled={!pdf || pageNumber >= pdf.numPages}
          onClick={() => go(pageNumber + 1)}
        >
          ›
        </button>
        <button
          aria-label="Zoom out"
          disabled={zoom <= 0.5}
          onClick={() => setZoom(Math.max(0.5, zoom - 0.25))}
        >
          −
        </button>
        <button
          title="Fit width"
          onClick={() => {
            setZoom(1);
            desk.current?.scrollTo({ left: 0 });
          }}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          aria-label="Zoom in"
          disabled={zoom >= 3}
          onClick={() => setZoom(Math.min(3, zoom + 0.25))}
        >
          +
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void findNext();
          }}
        >
          <input
            type="search"
            aria-label="Find in PDF"
            placeholder="Find in PDF"
            value={find}
            onChange={(e) => {
              setFind(e.target.value);
              setStatus("");
            }}
          />
          <button disabled={!find.trim()}>Find next</button>
        </form>
        <span role="status">{status}</span>
        <button
          aria-pressed={!!bookmark}
          onClick={() =>
            bookmark
              ? edit(bookmark)
              : edit(
                  undefined,
                  create("Bookmark", [
                    [0, 0],
                    [0, 0],
                  ]),
                )
          }
        >
          {bookmark ? "Bookmarked" : "Bookmark"}
        </button>
        <a href={fileUrl} target="_blank" rel="noreferrer">
          Original ↗
        </a>
      </div>
      <div className={s.toolbar}>
        {tools.map((t) => (
          <button
            key={t}
            aria-pressed={tool === t}
            onClick={() => {
              select(undefined);
              setTool(t);
              window.getSelection()?.removeAllRanges();
            }}
          >
            {t}
          </button>
        ))}
        <input
          type="color"
          aria-label="Ink color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
        />
        <button disabled={!canUndo} onClick={undo}>
          Undo
        </button>
        <button disabled={!canRedo} onClick={redo}>
          Redo
        </button>
        <button
          aria-pressed={margin}
          onClick={() => {
            setMargin(!margin);
            if (!margin) setZoom(width / (width + extra));
            else setZoom(1);
          }}
        >
          Canvas
        </button>
      </div>
      {(answer || pending || failure) && (
        <div className={s.explanation}>
          <button
            onClick={() => {
              serial.current++;
              explain(undefined);
              fail("");
              setPending(false);
            }}
          >
            Close
          </button>
          {pending && <span role="status">Explaining this passage…</span>}
          {failure && <span role="alert">{failure}</span>}
          {answer && (
            <>
              <p>{answer.content}</p>
              {answer.citations.map((c) => (
                <button key={c.chunkId} onClick={() => go(c.page || 1)}>
                  p. {c.page || 1} · {c.quote}
                </button>
              ))}
            </>
          )}
        </div>
      )}
      {selection && (
        <div className={s.actions}>
          {ready && <button onClick={clarify}>Explain here</button>}
          <button onClick={() => action("Highlight")}>Highlight</button>
          <button onClick={() => action("Comment")}>Comment</button>
          <button className="primary" onClick={() => action("Ask")}>
            Ask about selection
          </button>
          <button onClick={() => select(undefined)}>Cancel</button>
        </div>
      )}
      {note && (
        <form
          key={note.id}
          className={s.actions}
          onSubmit={(e) => {
            e.preventDefault();
            const text = String(new FormData(e.currentTarget).get("note")).trim();
            if (text) {
              edit(
                marks.find((m) => m.id === note.id),
                { ...note, text },
              );
              setNote(undefined);
            }
          }}
        >
          <textarea
            required
            autoFocus
            name="note"
            aria-label="Note text"
            placeholder="Write a note…"
            defaultValue={note.text}
            maxLength={10000}
          />
          <button className="primary">Save note</button>
          <button type="button" onClick={() => setNote(undefined)}>
            Cancel
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      <div className={s.desk} ref={desk}>
        {loading && !error && <small>Rendering page…</small>}
        <div
          style={{
            width: full * scale,
            height: height * scale,
            margin: "0 auto",
            visibility: loading ? "hidden" : "visible",
          }}
        >
          <div
            ref={surface}
            className={s.surface}
            style={{ width: full, height, transform: `scale(${scale})` }}
            onPointerDown={() => select(undefined)}
          >
            <div className={s.sheet} ref={paper} />
            <div className={s.sheet} ref={layer} />
            <svg
              aria-label="Drawing layer"
              className={s.overlay}
              width={full}
              height={height}
              style={{ pointerEvents: tool === "Select" ? "none" : "auto" }}
              onPointerDown={start}
              onPointerMove={(e) => move(e)}
              onPointerUp={(e) => move(e, true)}
              onPointerCancel={() => draw(undefined)}
            >
              {[...here.filter((m) => m.id !== draft?.id), ...(draft ? [draft] : [])].map((m) => (
                <g
                  data-id={m.id}
                  key={m.id}
                  stroke={m.color}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                  onPointerDown={() => {
                    if (tool === "Erase") edit(m);
                  }}
                >
                  {drawing(m)}
                </g>
              ))}
            </svg>
            {here
              .filter((m) => m.text && m.kind !== "Bookmark")
              .map((m) => (
                <button
                  key={m.id}
                  className={s.pin}
                  style={{
                    left: m.quote ? width - 46 : Math.min(full - 185, Math.max(0, m.points[0][0] + 12)),
                    top: Math.min(height - 50, m.points[0][1]),
                    pointerEvents: tool === "Select" ? "auto" : "none",
                  }}
                  title={m.text}
                  onClick={() => setNote(m)}
                >
                  {m.quote ? "✎" : m.text}
                </button>
              ))}
          </div>
        </div>
      </div>
    </section>
  );
}
