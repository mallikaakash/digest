import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Mark, Point } from "@/lib/annotations";
import { W } from "./pdf-page";
import s from "./pdf-viewer.module.css";

export function newMark(page: number, kind: Mark["kind"], points: Point[], quote = ""): Mark {
  return {
    id: crypto.randomUUID(),
    kind,
    page,
    points,
    quote,
    text: "",
    color: "#ffda59",
    updated: Date.now(),
    style: quote ? "highlight" : undefined,
  };
}
export function usePassage(desk: RefObject<HTMLDivElement | null>) {
  const [selection, select] = useState<Mark>();
  const last = useRef<Mark | undefined>(undefined);
  useEffect(() => {
    let dragging = false,
      frame = 0;
    function capture() {
      const sel = window.getSelection();
      if (!sel?.rangeCount || sel.isCollapsed) {
        select(undefined);
        return;
      }
      const range = sel.getRangeAt(0);
      const layer = range.startContainer.parentElement?.closest<HTMLElement>("[data-text]");
      if (!layer || !desk.current?.contains(layer) || !layer.contains(range.endContainer)) {
        select(undefined);
        return;
      }
      const bounds = layer.getBoundingClientRect(),
        scale = bounds.width / W;
      const points: Point[] = [];
      for (const r of range.getClientRects()) {
        if (r.width < 0.5 || r.height < 1 || r.width > bounds.width + 1) continue;
        const l = (r.left - bounds.left) / scale,
          t = (r.top - bounds.top) / scale,
          b = (r.bottom - bounds.top) / scale,
          right = (r.right - bounds.left) / scale;
        const prev = points.at(-2),
          end = points.at(-1);
        if (
          prev &&
          end &&
          Math.abs(prev[1] - t) < 2 &&
          Math.abs(end[1] - b) < 2 &&
          l <= end[0] + 3 &&
          l >= prev[0] - 1
        )
          end[0] = Math.max(end[0], right);
        else points.push([l, t], [right, b]);
      }
      const quote = sel.toString().trim();
      if (!points.length || !quote) {
        select(undefined);
        return;
      }
      const mark = newMark(Number(layer.dataset.text), "Highlight", points, quote);
      mark.context = {
        before: (range.startContainer.textContent || "").slice(0, range.startOffset).slice(-64),
        after: (range.endContainer.textContent || "").slice(range.endOffset, range.endOffset + 64),
      };
      last.current = mark;
      select(mark);
    }
    function changed() {
      cancelAnimationFrame(frame);
      if (!dragging) frame = requestAnimationFrame(capture);
    }
    function down(e: PointerEvent) {
      if (desk.current?.contains(e.target as Node)) {
        dragging = true;
        if (window.getSelection()?.isCollapsed) last.current = undefined;
        select(undefined);
        cancelAnimationFrame(frame);
      }
    }
    function up() {
      if (dragging) {
        dragging = false;
        changed();
      }
    }
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", up, true);
    document.addEventListener("selectionchange", changed);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", up, true);
      document.removeEventListener("selectionchange", changed);
    };
  }, [desk]);
  return {
    selection,
    last,
    clear: () => {
      select(undefined);
      window.getSelection()?.removeAllRanges();
    },
  };
}
export function Floating({
  desk,
  anchor,
  children,
}: {
  desk: RefObject<HTMLDivElement | null>;
  anchor: Mark;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!,
      root = desk.current!;
    function position() {
      el.style.maxWidth = Math.min(530, root.clientWidth - 14) + "px";
      const page = root.querySelector<HTMLElement>('[data-surface="' + anchor.page + '"]');
      const rect = page?.getBoundingClientRect(),
        box = root.getBoundingClientRect();
      const scale = rect && page ? rect.width / page.offsetWidth : 1;
      const [x, y] = anchor.points[0],
        [r, b] = anchor.points[1];
      const left = (rect?.x ?? box.x) + (scale * (x + r)) / 2 - el.offsetWidth / 2;
      const top = (rect?.y ?? box.y) + scale * y - 10 - el.offsetHeight;
      const bottom = (rect?.y ?? box.y) + scale * b + 10;
      const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
      el.style.left = clamp(left, box.left + 6, box.right - el.offsetWidth - 6) + "px";
      el.style.top =
        clamp(
          top < box.top ? bottom : top,
          Math.max(6, box.top + 4),
          Math.min(window.innerHeight, box.bottom) - el.offsetHeight - 4,
        ) + "px";
    }
    const resize = new ResizeObserver(position);
    resize.observe(el);
    resize.observe(root);
    position();
    window.addEventListener("scroll", position, true);
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", position, true);
    };
  }, [desk, anchor]);
  return (
    <div
      ref={ref}
      className={s.floating}
      onPointerDown={(e) => {
        if ((e.target as Element).closest("button")) e.preventDefault();
      }}
    >
      {children}
    </div>
  );
}
