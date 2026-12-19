"use client";
import { useEffect, useRef, useState } from "react";
import {
  convertToExcalidrawElements,
  CaptureUpdateAction,
  Excalidraw,
  exportToBlob,
  exportToSvg,
  serializeAsJSON,
  getNonDeletedElements,
  hashElementsVersion,
} from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI, AppState } from "@excalidraw/excalidraw/types";
import "@excalidraw/excalidraw/index.css";
import { requestJson } from "@/components/api";
import { download, type Launch, type Scene } from "./scenes";
import s from "./pdf-viewer.module.css";

type Props = {
  scope: string;
  launch: Launch;
  initial: Scene;
  paper?: HTMLCanvasElement;
  close: (scene: Scene) => void;
};
export default function DrawingEditor({ scope, launch, initial, paper, close }: Props) {
  const api = useRef<ExcalidrawImperativeAPI | null>(null);
  const bg = useRef<HTMLDivElement>(null);
  const rev = useRef(initial.revision);
  const latest = useRef(initial);
  const pending = useRef(false);
  const busy = useRef<Promise<void> | null>(null);
  const timer = useRef(0);
  const [insert, insertText] = useState(launch.insertAt);
  const [status, setStatus] = useState("Saved locally");
  const [error, fail] = useState("");
  const [closing, finish] = useState(false);
  const fingerprint = useRef(hashElementsVersion(initial.elements));
  const [x, y] = launch.offset || [0, 0];
  const marginInput = useRef<HTMLTextAreaElement>(null);
  function sync(sx: number, sy: number, z: { value: number }) {
    if (bg.current)
      bg.current.style.transform = "scale(" + z.value + ") translate(" + sx + "px," + sy + "px)";
  }
  useEffect(() => {
    if (!paper || !bg.current) return;
    bg.current.replaceChildren(paper);
  }, [paper]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current || busy.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.clearTimeout(timer.current);
    };
  }, []);
  async function flush(): Promise<void> {
    if (busy.current) return busy.current;
    busy.current = (async () => {
      while (pending.current) {
        pending.current = false;
        try {
          const result = await requestJson<{ revision: number }>(
            "canvases?scope=" + encodeURIComponent(scope),
            { ...latest.current, page: launch.page, revision: rev.current },
            "PUT",
          );
          rev.current = result.revision;
          fail("");
        } catch (e) {
          pending.current = true;
          fail(e instanceof Error ? e.message : "Save failed");
          setStatus("Unsaved");
          return;
        }
      }
      setStatus("Saved locally");
    })();
    try {
      await busy.current;
    } finally {
      busy.current = null;
    }
  }
  function snapshot(force = false) {
    const editor = api.current;
    if (!editor) return;
    const elements = editor.getSceneElements();
    const hash = hashElementsVersion(elements);
    if (!force && hash === fingerprint.current) return;
    fingerprint.current = hash;
    const files = editor.getFiles();
    const used = Object.fromEntries(
      elements.flatMap((el) =>
        el.type === "image" && el.fileId && files[el.fileId] ? [[el.fileId, files[el.fileId]]] : [],
      ),
    );
    latest.current = { elements, files: used, revision: rev.current };
    pending.current = true;
    setStatus("Saving…");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 450);
  }
  async function done() {
    finish(true);
    if (api.current?.getAppState().editingTextElement) await new Promise(requestAnimationFrame);
    snapshot();
    window.clearTimeout(timer.current);
    await flush();
    if (!pending.current) close({ ...latest.current, revision: rev.current });
    else finish(false);
  }
  async function save(format: string) {
    const editor = api.current;
    if (!editor) return;
    const elements = getNonDeletedElements(editor.getSceneElements()),
      files = editor.getFiles();
    const options = { elements, files, appState: { exportBackground: false } };
    const blob =
      format === "png"
        ? await exportToBlob(options)
        : format === "svg"
          ? new Blob([(await exportToSvg(options)).outerHTML], { type: "image/svg+xml" })
          : new Blob([serializeAsJSON(elements, editor.getAppState(), files, "local")], {
              type: "application/json",
            });
    download(blob, (paper ? "page-" + launch.page : "research-board") + "." + format);
  }
  return (
    <div
      className={s.editor}
      aria-label={paper ? "Page drawing" : "Research canvas"}
      onKeyDownCapture={(e) => {
        if (
          !insert &&
          e.key === "Escape" &&
          !api.current?.getAppState().editingTextElement &&
          !api.current?.getAppState().openDialog &&
          !api.current?.getAppState().openMenu &&
          !Object.keys(api.current?.getAppState().selectedElementIds || {}).length
        ) {
          e.stopPropagation();
          void done();
        }
      }}
    >
      <div className={s.editorBar}>
        <strong>{paper ? "Drawing · p. " + launch.page : "Research canvas"}</strong>
        <small role="status">{status}</small>
        <select
          aria-label="Export drawing"
          value=""
          onChange={(e) =>
            void save(e.target.value).catch(() => fail("Add a drawing before exporting."))
          }
        >
          <option value="" disabled>
            Export
          </option>
          <option value="excalidraw">Excalidraw</option>
          <option value="png">PNG</option>
          <option value="svg">SVG</option>
        </select>
        <button className="primary" disabled={closing} onClick={() => void done()}>
          Done
        </button>
      </div>
      {error && (
        <div role="alert">
          {error} <button onClick={() => void flush()}>Retry</button>{" "}
          <button
            onClick={() => {
              if (confirm("Discard unsaved canvas changes?")) close(initial);
            }}
          >
            Discard changes
          </button>
        </div>
      )}
      <div className={s.stage}>
        {paper && <div ref={bg} className={s.backdrop} />}
        <Excalidraw
          autoFocus={!launch.insertAt}
          handleKeyboardGlobally={false}
          validateEmbeddable={false}
          initialData={{
            elements: initial.elements,
            files: initial.files,
            scrollToContent: !paper,
            appState: {
              viewBackgroundColor: paper ? "transparent" : "#f8f8f7",
              scrollX: x,
              scrollY: y,
              zoom: { value: (launch.scale || 1) as AppState["zoom"]["value"] },
              currentItemRoughness: 0,
              currentItemFontFamily: 2,
            },
          }}
          UIOptions={{
            canvasActions: {
              changeViewBackgroundColor: false,
              toggleTheme: false,
              saveAsImage: false,
              export: false,
            },
          }}
          excalidrawAPI={(editor) => {
            api.current = editor;
            requestAnimationFrame(() => {
              if (!editor.getAppState()) return;
              editor.setActiveTool({ type: launch.insertAt ? "selection" : launch.tool });
              if (launch.insertAt) marginInput.current?.focus();
              if (launch.selected)
                editor.updateScene({
                  appState: { selectedElementIds: { [launch.selected]: true } },
                });
              if (launch.source) {
                const last = editor.getSceneElements().at(-1);
                if (last) editor.scrollToContent(last, { animate: false });
              }
              if (launch.source) snapshot(true);
            });
          }}
          onChange={(_, state) => {
            sync(state.scrollX, state.scrollY, state.zoom);
            snapshot();
          }}
          onScrollChange={sync}
          onLinkOpen={(el, event) => {
            const { paper, page, mark } = el.customData || {};
            if (paper) {
              event.preventDefault();
              window.open(
                "/papers/" +
                  encodeURIComponent(String(paper)) +
                  "?page=" +
                  Number(page) +
                  (mark ? "&mark=" + encodeURIComponent(String(mark)) : ""),
                "_blank",
                "noopener",
              );
            }
          }}
        />
        {insert && (
          <textarea
            ref={marginInput}
            aria-label="Margin text"
            className={s.marginText}
            autoFocus
            placeholder="Type here…"
            style={{
              left: (x + insert[0]) * (launch.scale || 1),
              top: (y + insert[1]) * (launch.scale || 1),
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") insertText(undefined);
              if (e.key === "Enter" && !e.shiftKey) e.currentTarget.blur();
            }}
            onBlur={(e) => {
              const editor = api.current,
                text = e.currentTarget.value.trim();
              if (editor && text) {
                const items = convertToExcalidrawElements([
                  { type: "text", x: insert[0], y: insert[1], text, fontFamily: 2, fontSize: 22 },
                ]);
                editor.updateScene({
                  elements: [...editor.getSceneElements(), ...items],
                  captureUpdate: CaptureUpdateAction.IMMEDIATELY,
                });
              }
              insertText(undefined);
            }}
          />
        )}
      </div>
    </div>
  );
}
