import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Mark, Point } from "@/lib/annotations";
import { MessageSquare, StickyNote } from "lucide-react";
import { legacy, preview, type Scene } from "./scenes";
import s from "./pdf-viewer.module.css";

export const W = 1000;
export function markColor(m: Mark) {
  return m.style || m.kind === "Note" || legacy(m) ? m.color : "#ffda59";
}
export function paint(ctx: CanvasRenderingContext2D, marks: Mark[]) {
  for (const m of marks) {
    if (!m.quote) continue;
    ctx.save();
    ctx.fillStyle = markColor(m);
    const line = m.style === "underline" || m.style === "strike";
    ctx.globalAlpha = line ? 1 : 0.4;
    for (let i = 0; i < m.points.length; i += 2) {
      const [x, y] = m.points[i],
        [r, b] = m.points[i + 1];
      ctx.fillRect(
        x,
        line ? (m.style === "strike" ? (b + y) / 2 : b - 2) : y,
        r - x,
        line ? 2 : b - y,
      );
    }
    ctx.restore();
  }
}
export async function renderSheet(pdf: PDFDocumentProxy, n: number, density: number) {
  const page = await pdf.getPage(n);
  const viewport = page.getViewport({ scale: W / page.getViewport({ scale: 1 }).width });
  const ratio = Math.min(density, Math.sqrt(15000000 / (W * viewport.height)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(W * ratio);
  canvas.height = Math.ceil(viewport.height * ratio);
  canvas.dataset.testid = "pdf-viewer-canvas";
  const task = page.render({ canvas, viewport, transform: [ratio, 0, 0, ratio, 0, 0] });
  return { task, canvas, viewport, page };
}
export function Sketch({ scene, mini = false }: { scene: Scene; mini?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    preview(scene)
      .then((p) => {
        if (!p || !active || !ref.current) return;
        if (!mini)
          Object.assign(p.canvas.style, {
            position: "absolute",
            left: p.x + "px",
            top: p.y + "px",
            width: p.w + "px",
            height: p.h + "px",
          });
        ref.current.replaceChildren(p.canvas);
      })
      .catch(() => {
        if (ref.current) ref.current.textContent = "Preview unavailable";
      });
    return () => {
      active = false;
    };
  }, [scene, mini]);
  return <div ref={ref} className={mini ? s.thumbnail : s.sketch} />;
}
export function hitMark(m: Mark, [x, y]: Point) {
  for (let i = 0; i < m.points.length - 1; i += 2) {
    const [l, t] = m.points[i],
      [r, b] = m.points[i + 1];
    if (x >= l && x <= r && y >= t && y <= b) return true;
  }
  return false;
}

type Props = {
  pdf: PDFDocumentProxy;
  n: number;
  scale: number;
  full: number;
  marks: Mark[];
  scene?: Scene;
  current: boolean;
  focus?: string;
  note: (m: Mark) => void;
  edit: (a: Mark, b: Mark) => void;
  draw: (id?: string) => void;
  search: string;
};
export function PdfPage({
  pdf,
  n,
  scale,
  full,
  marks,
  scene,
  current,
  focus,
  note,
  edit,
  draw,
  search,
}: Props) {
  const wrap = useRef<HTMLDivElement>(null),
    sheet = useRef<HTMLDivElement>(null),
    text = useRef<HTMLDivElement>(null);
  const [height, size] = useState(1294);
  const [seen, show] = useState(n === 1);
  const [error, fail] = useState(false);
  const visible = current || seen;
  const density = Math.max(
    1,
    Math.min(3, Math.ceil(scale * (typeof window === "undefined" ? 1 : devicePixelRatio) * 2) / 2),
  );
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => show(entry.isIntersecting), {
      rootMargin: "900px 0px",
    });
    observer.observe(wrap.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    let dead = false;
    let cancel = () => {};
    async function load() {
      const { task, canvas, page, viewport } = await renderSheet(pdf, n, density);
      if (dead) {
        task.cancel();
        await task.promise;
        return;
      }
      cancel = () => task.cancel();
      size(viewport.height);
      const { TextLayerBuilder } = await import("pdfjs-dist/web/pdf_viewer.mjs");
      if (dead) return;
      const { TextLayerImages } = await import("pdfjs-dist");
      const builder = new TextLayerBuilder({ pdfPage: page });
      builder.div.classList.add(s.text);
      builder.div.style.setProperty("--total-scale-factor", String(viewport.scale * page.userUnit));
      cancel = () => {
        task.cancel();
        builder.cancel();
      };
      await Promise.all([
        task.promise,
        builder.render({ viewport, images: new TextLayerImages(0, [], viewport, () => canvas) }),
      ]);
      if (dead) return;
      sheet.current?.replaceChildren(canvas);
      text.current?.replaceChildren(builder.div);
      fail(false);
    }
    load().catch(() => {
      if (!dead) fail(true);
    });
    return () => {
      dead = true;
      cancel();
    };
  }, [visible, n, pdf, density]);
  useEffect(() => {
    if (!search || !visible) return;
    const layer = text.current!;
    function match() {
      const spans = Array.from(layer.querySelectorAll("span")).filter((a) => !a.children.length);
      const parts = spans.map((a) => a.textContent?.toLowerCase().replace(/\s/g, "") || "");
      const start = parts.join("").indexOf(search);
      if (start < 0) return;
      let offset = 0;
      const found = spans.filter((_, i) => {
        const a = offset;
        offset += parts[i].length;
        return offset > start && a < start + search.length;
      });
      found.forEach((a) => a.classList.add(s.match));
      found[0]?.scrollIntoView({ block: "center", inline: "nearest" });
    }
    const observer = new MutationObserver(match);
    observer.observe(layer, { childList: true });
    match();
    return () => {
      observer.disconnect();
      layer.querySelectorAll("." + s.match).forEach((a) => a.classList.remove(s.match));
    };
  }, [search, visible]);
  const pins = marks
    .filter((m) => m.text && m.kind !== "Bookmark")
    .sort((a, b) => a.points[0][1] - b.points[0][1]);
  let last = -40;
  return (
    <div
      ref={wrap}
      className={s.page}
      data-page={n}
      style={{ width: full * scale, height: height * scale }}
    >
      {visible && (
        <div
          data-surface={n}
          className={s.surface}
          style={{ width: full, height, transform: "scale(" + scale + ")" }}
        >
          <div ref={sheet} className={s.sheet}>
            {error && <p role="alert">Unable to render page {n}</p>}
          </div>
          <div ref={text} className={s.sheet} data-text={n} />
          <svg className={s.overlay} width={full} height={height} aria-label="Drawing layer">
            {marks
              .filter((m) => m.kind !== "Bookmark" && (!scene || !legacy(m)))
              .map((m) => {
                const [x, y] = m.points[0],
                  [u, v] = m.points.at(-1)!;
                const w = Math.abs(u - x),
                  h = Math.abs(v - y);
                return (
                  <g
                    key={m.id}
                    data-mark={m.id}
                    className={focus === m.id ? s.focused : undefined}
                    fill="none"
                    stroke={markColor(m)}
                    strokeWidth={3}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    style={{ pointerEvents: legacy(m) ? "stroke" : "none" }}
                    onClick={() => {
                      if (legacy(m)) draw(m.id);
                    }}
                  >
                    {m.quote ? (
                      m.points.map(([l, t], i) => {
                        if (i % 2) return null;
                        const [r, b] = m.points[i + 1];
                        return m.style === "underline" || m.style === "strike" ? (
                          <path
                            key={i}
                            d={
                              "M" +
                              l +
                              " " +
                              (m.style === "strike" ? (b + t) / 2 : b - 1) +
                              " H" +
                              r
                            }
                            strokeWidth={2}
                          />
                        ) : (
                          <rect
                            key={i}
                            x={l}
                            y={t}
                            width={r - l}
                            height={b - t}
                            fill={markColor(m)}
                            opacity={m.resolved ? 0.16 : 0.4}
                            stroke="none"
                          />
                        );
                      })
                    ) : m.kind === "Box" ? (
                      <rect x={Math.min(x, u)} y={Math.min(y, v)} width={w} height={h} />
                    ) : m.kind === "Oval" ? (
                      <ellipse cx={(x + u) / 2} cy={(y + v) / 2} rx={w / 2} ry={h / 2} />
                    ) : legacy(m) ? (
                      <polyline points={m.points.join(" ")} />
                    ) : null}
                  </g>
                );
              })}
          </svg>
          {scene && scene.elements.length > 0 && <Sketch scene={scene} />}
          {pins.map((m) => {
            const [x, y] = m.points[0];
            const left = m.quote ? W - 36 : Math.max(0, Math.min(full - 175, x));
            const top = m.quote ? (last = Math.max(last + 35, y)) : Math.min(height - 40, y);
            return (
              <button
                type="button"
                key={m.id}
                data-pin={m.id}
                title={m.text}
                aria-label={"Edit " + m.kind + " " + m.text}
                className={s.pin}
                data-small={!!m.quote || m.collapsed}
                data-focus={focus === m.id}
                style={{
                  left,
                  top: Math.min(height - 34, top),
                  background: m.quote ? "var(--paper)" : m.updated ? m.color : "#ffe28a",
                  opacity: m.resolved ? 0.6 : 1,
                }}
                onPointerDown={(e) => {
                  if (m.quote) return;
                  const el = e.currentTarget,
                    ox = e.clientX,
                    oy = e.clientY;
                  el.setPointerCapture(e.pointerId);
                  el.onpointermove = (ev) => {
                    el.style.left =
                      Math.min(full - 35, Math.max(0, left + (ev.clientX - ox) / scale)) + "px";
                    el.style.top =
                      Math.min(height - 35, Math.max(0, top + (ev.clientY - oy) / scale)) + "px";
                  };
                  el.onpointerup = (ev) => {
                    el.onpointermove = null;
                    el.onpointerup = null;
                    if (Math.hypot(ev.clientX - ox, ev.clientY - oy) > 4) {
                      const p: Point = [parseFloat(el.style.left), parseFloat(el.style.top)];
                      edit(m, { ...m, points: [p, p] });
                      el.dataset.moved = "1";
                    }
                  };
                  el.onpointercancel = () => {
                    el.onpointermove = null;
                    el.style.left = left + "px";
                    el.style.top = top + "px";
                  };
                }}
                onClick={(e) => {
                  if (e.currentTarget.dataset.moved) {
                    delete e.currentTarget.dataset.moved;
                    return;
                  }
                  note(m);
                }}
              >
                {m.quote ? (
                  <MessageSquare size={17} />
                ) : m.collapsed ? (
                  <StickyNote size={17} />
                ) : (
                  m.text
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
