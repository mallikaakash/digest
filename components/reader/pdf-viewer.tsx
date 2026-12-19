"use client";
import {
  useLayoutEffect,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
  type MouseEvent,
} from "react";
import dynamic from "next/dynamic";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Bookmark,
  Search,
  Download,
  Square,
  ArrowUpRight,
  Type,
  PenLine,
  MousePointer2,
  StickyNote,
  PanelRightOpen,
  Shapes,
  Scan,
  Copy,
  Trash2,
  Undo2,
  Redo2,
  Underline,
  Strikethrough,
  Highlighter,
  Ellipsis,
  X,
} from "lucide-react";
import type { Mark, Point } from "@/lib/annotations";
import { requestJson } from "@/components/api";
import type { ChatAssistantMessage } from "@/lib/chat/types";
import { clearDraft, restoreDrafts } from "./drafts";
import { Formatted, Palette, NoteEditor, colors } from "./notebook";
import { newMark, usePassage, Floating } from "./selection";
import { PdfPage, W, hitMark, paint, renderSheet } from "./pdf-page";
import {
  engine,
  readScenes,
  addSource,
  fromLegacy,
  type Scene,
  type Scenes,
  type Launch,
  type Source,
  type Tool,
} from "./scenes";
import s from "./pdf-viewer.module.css";

const DrawingEditor = dynamic(() => import("./drawing-editor"), {
  ssr: false,
  loading: () => <div className={s.loading}>Opening drawing tools…</div>,
});
export type Controls = {
  open: (m?: Mark, editing?: boolean) => void;
  draw: (n: number, id?: string) => void;
  board: (m: Mark) => void;
  drop: () => void;
  go: (n: number) => void;
};
type Props = {
  ref: Ref<Controls>;
  ready: boolean;
  paperId: string;
  title: string;
  pageNumber: number;
  go: (n: number) => void;
  marks: Mark[];
  edit: (before?: Mark, after?: Mark) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  ask: (text: string) => void;
  scenes: Scenes;
  setScenes: (v: Scenes) => void;
};
const tools = [
  ["selection", "Edit drawing", MousePointer2],
  ["freedraw", "Pen", PenLine],
  ["rectangle", "Box", Square],
  ["arrow", "Arrow", ArrowUpRight],
  ["text", "Text box", Type],
] as const;
type Editor = { launch: Launch; initial: Scene; paper?: HTMLCanvasElement };
export function PdfViewer({
  ref,
  ready,
  paperId,
  title,
  pageNumber,
  go,
  marks,
  edit,
  undo,
  redo,
  canUndo,
  canRedo,
  ask,
  scenes,
  setScenes,
}: Props) {
  const fileUrl = "/api/v1/papers/" + paperId + "/file";
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const desk = useRef<HTMLDivElement>(null);
  const [panning, pan] = useState(false);
  const [zoom, setZoom] = useState(1),
    [fit, setFit] = useState(800),
    [margin, setMargin] = useState(() => marks.some((m) => m.points.some(([x]) => x > W)));
  const [error, fail] = useState(""),
    [busy, work] = useState(""),
    [loaded, load] = useState(false);
  const [find, setFind] = useState(""),
    [result, found] = useState<{ page: number; query: string }>();
  const [note, setNote] = useState<Mark>(),
    [active, activate] = useState<Mark>(),
    [focus, spot] = useState<string>();
  const [editor, setEditor] = useState<Editor>(),
    [mode, modeTo] = useState<"note" | "figure">(),
    [crop, cropping] = useState<number[]>();
  const [ink, choose] = useState(colors[0]),
    [more, expand] = useState(false);
  const [explanation, explain] = useState<{
    mark: Mark;
    answer?: ChatAssistantMessage;
    error?: string;
  }>();
  const { selection, clear, last } = usePassage(desk);
  const full = margin ? 1560 : W,
    scale = (fit * zoom) / full;
  const bookmark = marks.find((m) => m.page === pageNumber && m.kind === "Bookmark");
  const draftKey = "digest-new-" + paperId;
  const initialMarks = useRef(marks);
  const [recover, recovery] = useState(false);
  const jumped = useRef(false);
  const focusTimer = useRef(0);
  const frame = useRef(0);
  const current = useRef(pageNumber);
  current.current = pageNumber;
  const status = useRef(false);
  useEffect(() => {
    let dead = false,
      dispose = () => {};
    recovery(!!localStorage.getItem(draftKey));
    function warnDraft(e: Event) {
      if ((e as CustomEvent<string>).detail === paperId)
        fail("Could not sync a draft with the library. Save the note before quitting.");
    }
    window.addEventListener("digest-draft-error", warnDraft);
    restoreDrafts(paperId)
      .then((drafts) => {
        if (dead) return;
        for (const draft of drafts) {
          const key = "digest-draft-" + paperId + "-" + draft.id;
          if (localStorage.getItem(key) === null) localStorage.setItem(key, draft.text);
          if (
            !initialMarks.current.some((m) => m.id === draft.id) &&
            !localStorage.getItem(draftKey)
          ) {
            localStorage.setItem(draftKey, JSON.stringify(draft));
            recovery(true);
          }
        }
      })
      .catch(() => {
        if (!dead) fail("Could not restore note drafts.");
      });
    import("pdfjs-dist")
      .then(async (js) => {
        if (dead) return;
        js.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const task = js.getDocument(fileUrl);
        dispose = () => {
          void task.destroy();
        };
        const doc = await task.promise;
        if (!dead) setPdf(doc);
      })
      .catch(() => {
        if (!dead) fail("Could not open this paper. Try the original PDF.");
      });
    readScenes(paperId)
      .then((v) => {
        if (!dead) {
          setScenes(v);
          load(true);
          if (Object.values(v).some((scene) => scene.elements.some((el) => el.x + el.width > W)))
            setMargin(true);
        }
      })
      .catch(() => {
        if (!dead) fail("Could not load drawings. Reload before editing.");
      });
    const observer = new ResizeObserver(() =>
      setFit(Math.max(180, desk.current!.clientWidth - 30)),
    );
    observer.observe(desk.current!);
    return () => {
      dead = true;
      window.removeEventListener("digest-draft-error", warnDraft);
      dispose();
      observer.disconnect();
      clearTimeout(focusTimer.current);
      cancelAnimationFrame(frame.current);
    };
  }, [paperId, fileUrl, draftKey, setScenes]);
  function pageEl(n: number) {
    return desk.current?.querySelector<HTMLElement>('[data-page="' + n + '"]');
  }
  function jump(n: number, m?: Mark) {
    if (n < 1 || !pdf || n > pdf.numPages) return;
    go(n);
    if (m && m.points[0][0] > W) setMargin(true);
    requestAnimationFrame(() => {
      const el = pageEl(n),
        root = desk.current;
      if (!el || !root) return;
      const ratio = el.clientWidth / (m && m.points[0][0] > W ? 1560 : full);
      const [x, y] = m?.points[0] || [0, 0];
      root.scrollTo({
        top: el.offsetTop + (m ? y * ratio - root.clientHeight * 0.4 : -12),
        left: m ? x * ratio - root.clientWidth * 0.4 : 0,
      });
      if (m) {
        spot(m.id);
        clearTimeout(focusTimer.current);
        focusTimer.current = window.setTimeout(() => spot(undefined), 1800);
      }
    });
  }
  useEffect(() => {
    if (!pdf || jumped.current) return;
    jumped.current = true;
    const params = new URLSearchParams(location.search);
    const n = Math.max(1, Math.min(pdf.numPages, Number(params.get("page")) || current.current));
    if (n > 1 || params.has("mark"))
      jump(
        n,
        marks.find((m) => m.id === params.get("mark")),
      );
  });
  function scrolled() {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const el = desk.current;
      if (!el) return;
      const y = el.scrollTop + el.clientHeight * 0.37;
      const pages = el.querySelectorAll<HTMLElement>("[data-page]");
      let lo = 0,
        hi = pages.length - 1;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (pages[mid].offsetTop <= y) lo = mid;
        else hi = mid - 1;
      }
      if (pages.length && lo + 1 !== current.current) go(lo + 1);
    });
  }
  // Keep the document point under the pointer fixed across a React layout change.
  const anchor = useRef<
    { page: HTMLElement; x: number; y: number; dx: number; dy: number } | undefined
  >(undefined);
  const gesture = useRef(1);
  function resize(next: number, wide = margin, clientX?: number, clientY?: number) {
    const root = desk.current;
    if (!root) return;
    next = Math.max(0.5, Math.min(4, Math.round(next * 100) / 100));
    if (next === zoom && wide === margin) return;
    const rect = root.getBoundingClientRect();
    const x = clientX ?? rect.left + root.clientWidth / 2;
    const y = clientY ?? rect.top + Math.min(80, root.clientHeight / 2);
    const page =
      document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-page]") ??
      pageEl(current.current);
    if (page && root.contains(page)) {
      const bounds = page.getBoundingClientRect();
      anchor.current = { page, x, y, dx: (x - bounds.left) / scale, dy: (y - bounds.top) / scale };
    }
    setMargin(wide);
    setZoom(next);
  }
  useLayoutEffect(() => {
    const root = desk.current,
      a = anchor.current;
    if (!root || !a) return;
    anchor.current = undefined;
    const bounds = a.page.getBoundingClientRect();
    root.scrollLeft = zoom <= 1 ? 0 : root.scrollLeft + bounds.left + a.dx * scale - a.x;
    root.scrollTop += bounds.top + a.dy * scale - a.y;
  }, [scale, zoom, margin]);
  useEffect(() => {
    const root = desk.current;
    if (!root || editor) return;
    function wheel(e: WheelEvent) {
      if (!(e.ctrlKey || e.metaKey) || !e.deltaY) return;
      e.preventDefault();
      const delta =
        e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? root!.clientHeight : 1);
      resize(
        zoom * Math.exp(-Math.max(-60, Math.min(60, delta)) * 0.009),
        margin,
        e.clientX,
        e.clientY,
      );
    }
    function pinch(e: Event) {
      const event = e as globalThis.MouseEvent & { scale: number };
      e.preventDefault();
      if (e.type === "gesturestart") gesture.current = zoom;
      else if (Number.isFinite(event.scale))
        resize(gesture.current * event.scale, margin, event.clientX, event.clientY);
    }
    root.addEventListener("wheel", wheel, { passive: false });
    root.addEventListener("gesturestart", pinch, { passive: false });
    root.addEventListener("gesturechange", pinch, { passive: false });
    return () => {
      root.removeEventListener("wheel", wheel);
      root.removeEventListener("gesturestart", pinch);
      root.removeEventListener("gesturechange", pinch);
    };
  });
  function dismiss() {
    last.current = undefined;
    clear();
    activate(undefined);
    setNote(undefined);
    modeTo(undefined);
    explain(undefined);
    expand(false);
    recovery(!!localStorage.getItem(draftKey));
  }
  function write(m: Mark) {
    dismiss();
    if (!marks.some((a) => a.id === m.id)) {
      const previous = localStorage.getItem(draftKey);
      if (previous && JSON.parse(previous).id !== m.id) {
        const old: Mark = JSON.parse(previous),
          text = localStorage.getItem("digest-draft-" + paperId + "-" + old.id);
        if (text?.trim()) {
          edit(undefined, { ...old, text });
          clearDraft(paperId, old.id);
        }
      }
      localStorage.setItem(draftKey, JSON.stringify(m));
    }
    setNote(m);
    recovery(false);
  }
  function finish(m: Mark) {
    clearDraft(paperId, m.id);
    if (JSON.parse(localStorage.getItem(draftKey) || "null")?.id === m.id)
      localStorage.removeItem(draftKey);
    dismiss();
  }
  function open(m?: Mark, editing = false) {
    if (!m) {
      const y = Math.max(
        25,
        (desk.current!.scrollTop - (pageEl(pageNumber)?.offsetTop || 0)) / scale + 100,
      );
      write(
        newMark(pageNumber, "Note", [
          [65, y],
          [65, y],
        ]),
      );
      return;
    }
    jump(m.page, m);
    if (editing) write(m);
    else if (m.kind !== "Bookmark") {
      dismiss();
      activate(m);
    }
  }
  function source(m: Mark): Source {
    return {
      paper: paperId,
      page: m.page,
      title,
      mark: marks.some((a) => a.id === m.id) ? m.id : undefined,
      quote: [m.quote, m.text].filter(Boolean).join("\n"),
    };
  }
  async function launch(
    page: number,
    tool: Tool = "selection",
    selected?: string,
    excerpt?: Source,
    insertAt?: Point,
  ) {
    if (!pdf || status.current || !loaded || editor) return;
    dismiss();
    status.current = true;
    work("Opening canvas…");
    fail("");
    try {
      const scene = page ? scenes[page] : (await readScenes("library"))[0];
      const local = marks.filter((m) => m.page === page);
      await engine();
      let initial = scene || { revision: 0, files: {}, elements: await fromLegacy(local) };
      if (excerpt) initial = await addSource(initial, excerpt);
      if (!page) {
        setEditor({ initial, launch: { page, tool, source: excerpt } });
        return;
      }
      const { canvas, task } = await renderSheet(pdf, page, Math.max(2, scale));
      await task.promise;
      const ctx = canvas.getContext("2d")!;
      ctx.scale(canvas.width / W, canvas.width / W);
      paint(ctx, local);
      const el = pageEl(page)!;
      const bounds = el.getBoundingClientRect();
      const x = bounds.x / scale,
        y = page === current.current ? (bounds.y - 50) / scale : 140 / scale;
      setEditor({
        initial,
        paper: canvas,
        launch: { page, tool, selected, scale, offset: [x, y], insertAt },
      });
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not open canvas");
    } finally {
      work("");
      status.current = false;
    }
  }
  useImperativeHandle(ref, () => ({
    open,
    draw: (n, id) => void launch(n, "selection", id),
    board: (m) => void launch(0, "selection", undefined, source(m)),
    drop: () => {
      if (last.current) write({ ...last.current, kind: "Comment", color: ink });
    },
    go: jump,
  }));
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        editor ||
        busy ||
        !(e.target instanceof Element) ||
        e.target.closest("textarea,input,select,[contenteditable]")
      )
        return;
      if (e.key === "Escape") {
        dismiss();
        return;
      }
      if (e.altKey || e.metaKey || e.ctrlKey) {
        if (
          (e.metaKey || e.ctrlKey) &&
          !e.altKey &&
          ["+", "=", "-", "0"].includes(e.key) &&
          (desk.current?.matches(":hover") || e.target.closest('[data-testid="pdf-viewer-root"]'))
        ) {
          e.preventDefault();
          resize(e.key === "0" ? 1 : zoom + (e.key === "-" ? -0.25 : 0.25));
          return;
        }
        if (e.key.toLowerCase() === "z") {
          e.preventDefault();
          if (e.shiftKey) redo();
          else undo();
        }
        return;
      }
      if (e.code === "Space" && desk.current && !e.target.closest("button")) {
        e.preventDefault();
        pan(true);
        return;
      }
      if (note || e.repeat) return;
      const key = e.key.toLowerCase();
      if (key === "arrowleft") jump(pageNumber - 1);
      if (key === "arrowright") jump(pageNumber + 1);
      if (key === "t") void launch(pageNumber, "text");
      if (key === "p") void launch(pageNumber, "freedraw");
      if (key === "n") modeTo("note");
      if (key === "h" && selection) {
        edit(undefined, { ...selection, color: ink });
        dismiss();
      }
      if (key === "delete" && active) {
        edit(active);
        dismiss();
      }
    }
    function up(e: KeyboardEvent) {
      if (e.code === "Space") pan(false);
    }
    document.addEventListener("keydown", keys);
    document.addEventListener("keyup", up);
    return () => {
      document.removeEventListener("keydown", keys);
      document.removeEventListener("keyup", up);
    };
  });
  function point(e: MouseEvent) {
    const el = (e.target as Element).closest<HTMLElement>("[data-surface]");
    if (!el) return;
    const r = el.getBoundingClientRect();
    return {
      n: Number(el.dataset.surface),
      p: [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale] as Point,
      el,
    };
  }
  function click(e: MouseEvent) {
    if ((e.target as Element).closest("button,g")) return;
    const at = point(e);
    if (!at) return;
    const { p, n, el } = at;
    if (mode === "note") {
      write(newMark(n, "Note", [p, p]));
      return;
    }
    if (mode === "figure" || (p[0] <= W && window.getSelection()?.toString().trim())) return;
    const canvas = el.querySelector<HTMLCanvasElement>("." + s.sketch + " canvas");
    if (canvas) {
      const r = canvas.getBoundingClientRect(),
        x = ((e.clientX - r.x) * canvas.width) / r.width,
        y = ((e.clientY - r.y) * canvas.height) / r.height;
      if (
        canvas
          .getContext("2d")
          ?.getImageData(x - 4, y - 4, 9, 9)
          .data.some((a, i) => i % 4 === 3 && a > 20)
      ) {
        const [a, b] = p;
        const target = [...scenes[n].elements]
          .reverse()
          .find(
            (item) =>
              a >= Math.min(item.x, item.x + item.width) - 8 &&
              a <= Math.max(item.x, item.x + item.width) + 8 &&
              b >= Math.min(item.y, item.y + item.height) - 8 &&
              b <= Math.max(item.y, item.y + item.height) + 8,
          );
        void launch(n, "selection", target?.id);
        return;
      }
    }
    const mark = [...marks].reverse().find((m) => m.page === n && m.quote && hitMark(m, p));
    if (mark) {
      activate(mark);
      return;
    }
    if (p[0] > W && e.detail === 2) void launch(n, "text", undefined, undefined, p);
  }
  async function clarify(m: Mark) {
    dismiss();
    explain({ mark: m });
    try {
      const answer = await requestJson<ChatAssistantMessage>("papers/" + paperId + "/chat", {
        message: "Explain this passage briefly in plain language: “" + m.quote + "”",
        sourcePage: m.page,
      });
      if (!answer.citations.length) throw Error("No indexed source for this passage.");
      explain((old) => (old?.mark === m ? { mark: m, answer } : old));
    } catch (e) {
      explain((old) =>
        old?.mark === m
          ? { mark: m, error: e instanceof Error ? e.message : "Unable to explain" }
          : old,
      );
    }
  }
  function question(m: Mark) {
    dismiss();
    ask(
      "Explain this passage from page " +
        m.page +
        " in plain language:\n“" +
        m.quote +
        "”\n" +
        m.text,
    );
  }
  async function search() {
    if (!pdf || !find.trim()) return;
    const query = find.toLowerCase().replace(/\s/g, "");
    for (let i = 0; i < pdf.numPages; i++) {
      const n = ((pageNumber - 1 + i + (result ? 1 : 0)) % pdf.numPages) + 1;
      const text = await (await pdf.getPage(n)).getTextContent();
      if (
        text.items
          .map((t) => ("str" in t ? t.str : ""))
          .join("")
          .toLowerCase()
          .replace(/\s/g, "")
          .includes(query)
      ) {
        jump(n);
        found({ page: n, query });
        fail("");
        return;
      }
    }
    fail("No matching text found.");
  }
  async function exportPdf() {
    if (!pdf) return;
    work("Preparing PDF…");
    try {
      await (await import("./exports")).annotated(pdf, marks, scenes, title);
    } catch {
      fail("Could not export this PDF. The original is unchanged.");
    } finally {
      work("");
    }
  }
  const m = selection || active;
  function dropPassage(e: React.DragEvent) {
    e.preventDefault();
    if (last.current && e.dataTransfer.getData("text/plain").trim() === last.current.quote)
      void launch(0, "selection", undefined, source(last.current));
  }
  function markup(style: Mark["style"], color = active?.color || ink) {
    if (!m) return;
    edit(active, { ...m, style, color, updated: Date.now() });
    dismiss();
  }
  return (
    <section className={s.viewer} data-testid="pdf-viewer-root" aria-label="PDF viewer">
      <div className={s.toolbar}>
        <button
          aria-label="Previous page"
          disabled={pageNumber <= 1}
          onClick={() => jump(pageNumber - 1)}
        >
          <ChevronLeft />
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            jump(Number(new FormData(e.currentTarget).get("page")));
          }}
        >
          <input
            key={pageNumber}
            aria-label="Page number"
            type="number"
            name="page"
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
          onClick={() => jump(pageNumber + 1)}
        >
          <ChevronRight />
        </button>
        <button aria-label="Zoom out" disabled={zoom <= 0.5} onClick={() => resize(zoom - 0.25)}>
          <Minus />
        </button>
        <button title="Fit width" onClick={() => resize(1)}>
          {Math.round(zoom * 100)}%
        </button>
        <button
          aria-label="Zoom in"
          title="Zoom in · pinch or Ctrl/⌘ + scroll over the paper"
          disabled={zoom >= 4}
          onClick={() => resize(zoom + 0.25)}
        >
          <Plus />
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void search();
          }}
        >
          <input
            type="search"
            aria-label="Find in PDF"
            placeholder="Find in PDF"
            value={find}
            onChange={(e) => {
              setFind(e.target.value);
              found(undefined);
            }}
          />
          <button title="Find next" aria-label="Find next" disabled={!find.trim()}>
            <Search />
          </button>
        </form>
        <button
          aria-label={bookmark ? "Bookmarked" : "Bookmark"}
          aria-pressed={!!bookmark}
          title="Bookmark page"
          onClick={() =>
            bookmark
              ? edit(bookmark)
              : edit(
                  undefined,
                  newMark(pageNumber, "Bookmark", [
                    [0, 0],
                    [0, 0],
                  ]),
                )
          }
        >
          <Bookmark />
        </button>
        <button
          title="Export annotated PDF"
          aria-label="Export annotated PDF"
          disabled={!loaded || !!busy}
          onClick={() => void exportPdf()}
        >
          <Download />
        </button>
        <a href={fileUrl} target="_blank" rel="noreferrer">
          Original ↗
        </a>
      </div>
      <div className={s.tools}>
        {tools.map(([tool, label, Icon]) => (
          <button
            key={tool}
            aria-label={label}
            title={label + (tool === "text" ? " (T)" : tool === "freedraw" ? " (P)" : "")}
            disabled={!loaded || !pdf}
            onClick={() => void launch(pageNumber, tool)}
          >
            <Icon />
            {tool === "freedraw" && "Draw"}
          </button>
        ))}
        <button
          title="Place sticky note (N)"
          aria-label="Note"
          aria-pressed={mode === "note"}
          onClick={() => modeTo(mode === "note" ? undefined : "note")}
        >
          <StickyNote />
          Note
        </button>
        <button
          title="Clip figure to research canvas"
          aria-label="Clip figure"
          aria-pressed={mode === "figure"}
          onClick={() => modeTo(mode === "figure" ? undefined : "figure")}
        >
          <Scan />
        </button>
        <button
          title="Expand paper margin"
          aria-pressed={margin}
          onClick={() => resize(1, !margin)}
        >
          <PanelRightOpen />
          Canvas
        </button>
        <button
          title="Open or drop selected text here"
          onDragOver={(e) => e.preventDefault()}
          onDrop={dropPassage}
          disabled={!loaded || !pdf}
          onClick={() => void launch(0)}
        >
          <Shapes />
          Research canvas
        </button>
        <button
          disabled={!canUndo}
          aria-label="Undo"
          title="Undo annotation"
          onClick={() => {
            dismiss();
            undo();
          }}
        >
          <Undo2 />
        </button>
        <button
          disabled={!canRedo}
          aria-label="Redo"
          title="Redo annotation"
          onClick={() => {
            dismiss();
            redo();
          }}
        >
          <Redo2 />
        </button>
      </div>
      {recover && (
        <button
          className={s.hint}
          onClick={() => {
            const draft = JSON.parse(localStorage.getItem(draftKey)!);
            jump(draft.page, draft);
            write(draft);
          }}
        >
          Resume unfinished note
        </button>
      )}
      {(busy || mode) && (
        <div className={s.hint}>
          {busy ||
            (mode === "note"
              ? "Click anywhere to place a note"
              : "Drag over a figure to clip it")}{" "}
          {mode && <button onClick={dismiss}>Cancel</button>}
        </div>
      )}
      {error && (
        <div className={s.hint} role="alert">
          {error} <button onClick={() => fail("")}>Dismiss</button>
        </div>
      )}
      <div
        className={s.desk}
        ref={desk}
        onScroll={scrolled}
        data-mode={mode}
        data-pan={panning}
        onDragStart={(e) => {
          if (last.current) e.dataTransfer.setData("text/plain", last.current.quote);
        }}
        onPointerDown={(e) => {
          const root = e.currentTarget;
          if (panning || e.button === 1) {
            e.preventDefault();
            root.setPointerCapture(e.pointerId);
            const x = root.scrollLeft + e.clientX,
              y = root.scrollTop + e.clientY;
            root.onpointermove = (ev) => root.scrollTo(x - ev.clientX, y - ev.clientY);
            root.onlostpointercapture = () => {
              root.onpointermove = null;
            };
            return;
          }
          activate(undefined);
          expand(false);
          if (note) {
            setNote(undefined);
            recovery(!!localStorage.getItem(draftKey));
          }
          const at = point(e);
          if (at && at.p[0] > W && e.target === at.el) e.preventDefault();
          if (!at || mode !== "figure") return;
          e.preventDefault();
          const { el, n } = at;
          const canvas = el.querySelector<HTMLCanvasElement>('[data-testid="pdf-viewer-canvas"]');
          if (!canvas) return;
          const rect = canvas.getBoundingClientRect(),
            x = e.clientX,
            y = e.clientY;
          el.setPointerCapture(e.pointerId);
          el.onpointermove = (ev) =>
            cropping([
              Math.min(ev.clientX, x),
              Math.min(ev.clientY, y),
              Math.abs(ev.clientX - x),
              Math.abs(ev.clientY - y),
            ]);
          const stop = () => {
            el.onpointermove = null;
            el.onpointerup = null;
            el.onpointercancel = null;
            cropping(undefined);
          };
          el.onpointercancel = stop;
          el.onpointerup = (ev) => {
            stop();
            const a = Math.max(rect.x, Math.min(x, ev.clientX)),
              b = Math.max(rect.y, Math.min(y, ev.clientY)),
              w = Math.min(rect.right, Math.max(x, ev.clientX)) - a,
              h = Math.min(rect.bottom, Math.max(y, ev.clientY)) - b;
            if (w < 8 || h < 8) return;
            const clip = document.createElement("canvas"),
              ratio = canvas.width / rect.width;
            clip.width = w * ratio;
            clip.height = h * ratio;
            clip.getContext("2d")!.drawImage(canvas, -(a - rect.x) * ratio, -(b - rect.y) * ratio);
            void launch(0, "selection", undefined, {
              title,
              paper: paperId,
              page: n,
              quote: "",
              image: clip.toDataURL(),
            });
          };
        }}
        onClick={click}
      >
        {pdf ? (
          Array.from({ length: pdf.numPages }, (_, i) => (
            <PdfPage
              key={i}
              pdf={pdf}
              n={i + 1}
              scale={scale}
              full={full}
              current={i + 1 === pageNumber}
              scene={scenes[i + 1]}
              focus={focus}
              marks={marks.filter((a) => a.page === i + 1)}
              note={write}
              edit={edit}
              draw={(id) => void launch(i + 1, "selection", id)}
              search={result?.page === i + 1 ? result.query : ""}
            />
          ))
        ) : (
          <small>Opening PDF…</small>
        )}
      </div>
      {crop && (
        <div
          className={s.crop}
          style={{ left: crop[0], top: crop[1], width: crop[2], height: crop[3] }}
        />
      )}
      {m && !note && !editor && !mode && (
        <Floating desk={desk} anchor={m}>
          <div className={s.actions}>
            {m.quote && (
              <>
                <Palette
                  color={active?.color || ink}
                  choose={(c) => {
                    choose(c);
                    markup(m.style || "highlight", c);
                  }}
                />
                <button
                  title="Highlight (H)"
                  aria-label="Highlight"
                  onClick={() => markup("highlight")}
                >
                  <Highlighter />
                </button>
                <button
                  title="Underline"
                  aria-label="Underline"
                  onClick={() => markup("underline")}
                >
                  <Underline />
                </button>
                <button
                  title="Strikethrough"
                  aria-label="Strikethrough"
                  onClick={() => markup("strike")}
                >
                  <Strikethrough />
                </button>
              </>
            )}
            <button onClick={() => write(active || { ...m, kind: "Comment", color: ink })}>
              {active?.text ? "Edit note" : "Comment"}
            </button>
            {ready && m.quote && <button onClick={() => void clarify(m)}>Explain here</button>}
            {m.quote && (
              <button aria-label="Ask about selection" onClick={() => question(m)}>
                Ask AI
              </button>
            )}
            <button
              title="Copy"
              aria-label="Copy"
              onClick={() => {
                void navigator.clipboard.writeText(m.quote || m.text);
                dismiss();
              }}
            >
              <Copy />
            </button>
            <button title="More actions" aria-label="More actions" onClick={() => expand(!more)}>
              <Ellipsis />
            </button>
            {active && (
              <button
                aria-label="Delete annotation"
                onClick={() => {
                  edit(active);
                  dismiss();
                }}
              >
                <Trash2 />
              </button>
            )}
            {more && (
              <>
                <button
                  onClick={() => {
                    void navigator.clipboard.writeText(
                      (m.quote || m.text) + "\n— " + title + ", p. " + m.page,
                    );
                    dismiss();
                  }}
                >
                  Copy with source
                </button>
                <button onClick={() => void launch(0, "selection", undefined, source(m))}>
                  Send to research canvas
                </button>
              </>
            )}
          </div>
        </Floating>
      )}
      {note && (
        <Floating desk={desk} anchor={note}>
          <NoteEditor
            key={note.id}
            paperId={paperId}
            mark={note}
            save={(next) => {
              edit(
                marks.find((a) => a.id === note.id),
                next,
              );
              finish(note);
            }}
            cancel={() => finish(note)}
            remove={
              marks.some((a) => a.id === note.id)
                ? () => {
                    edit(note);
                    finish(note);
                  }
                : undefined
            }
            ask={() => question(note)}
          />
        </Floating>
      )}
      {explanation && (
        <Floating desk={desk} anchor={explanation.mark}>
          <div className={s.explanation}>
            <button aria-label="Close" onClick={dismiss}>
              <X />
            </button>
            {explanation.error ||
              (!explanation.answer ? (
                "Explaining this passage…"
              ) : (
                <>
                  <Formatted text={explanation.answer.content} />
                  {explanation.answer.citations.map((c) => (
                    <button
                      key={c.chunkId}
                      title={c.quote}
                      onClick={() => {
                        dismiss();
                        jump(c.page || 1);
                      }}
                    >
                      p. {c.page || 1} ↗
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      const { answer, mark } = explanation;
                      if (answer)
                        write({
                          ...mark,
                          kind: "Comment",
                          text: [
                            mark.text,
                            answer.content,
                            ...answer.citations.map((c) => "p. " + (c.page || 1) + " · " + c.quote),
                          ]
                            .filter(Boolean)
                            .join("\n\n"),
                        });
                    }}
                  >
                    Save to notes
                  </button>
                </>
              ))}
          </div>
        </Floating>
      )}
      {editor && (
        <DrawingEditor
          scope={editor.launch.page ? paperId : "library"}
          {...editor}
          close={(scene) => {
            if (editor.launch.page) {
              setScenes({ ...scenes, [editor.launch.page]: scene });
              if (scene.elements.some((el) => el.x + el.width > W)) resize(zoom, true);
            }
            setEditor(undefined);
          }}
        />
      )}
    </section>
  );
}
