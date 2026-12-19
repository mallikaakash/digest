import { storeDraft } from "./drafts";
import { useState } from "react";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import math from "remark-math";
import katex from "rehype-katex";
import "katex/dist/katex.min.css";
import { Pencil, Trash2, Plus, ArrowUpRight, Download } from "lucide-react";
import type { Mark } from "@/lib/annotations";
import { download, legacy, type Scenes } from "./scenes";
import { Sketch, markColor } from "./pdf-page";
import s from "./pdf-viewer.module.css";
export function Formatted({ text }: { text: string }) {
  return (
    <div className={s.formatted}>
      <Markdown
        remarkPlugins={[math, gfm]}
        rehypePlugins={[katex]}
        components={{
          img: ({ alt }) => <span>{alt}</span>,
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {text}
      </Markdown>
    </div>
  );
}
type Props = {
  marks: Mark[];
  scenes: Scenes;
  title: string;
  paperId: string;
  open: (m?: Mark, editing?: boolean) => void;
  remove: (m: Mark) => void;
  draw: (n: number, id?: string) => void;
  board: (m: Mark) => void;
  drop: () => void;
};
export function Notebook({
  marks,
  scenes,
  title,
  paperId,
  open,
  remove,
  draw,
  board,
  drop,
}: Props) {
  const [query, search] = useState(""),
    [kind, filter] = useState("All");
  const q = query.trim().toLowerCase();
  const entries = marks
    .filter((m) => !legacy(m) || !scenes[m.page] || m.text)
    .sort((a, b) => a.page - b.page || a.points[0][1] - b.points[0][1]);
  const visible = entries.filter(
    (m) =>
      (kind === "All" || kind === m.kind || (kind === "Drawing" && legacy(m))) &&
      (m.quote + " " + m.text + " " + m.page).toLowerCase().includes(q),
  );
  const pages = Object.keys(scenes)
    .map(Number)
    .filter(
      (n) =>
        scenes[n].elements.length &&
        (kind === "All" || kind === "Drawing") &&
        (!q ||
          String(n).includes(q) ||
          scenes[n].elements.some((e) => e.type === "text" && e.text.toLowerCase().includes(q))),
    );
  function exportNotes() {
    const md = entries
      .map(
        (m) =>
          "## [" +
          m.kind +
          " · p. " +
          m.page +
          "](" +
          location.origin +
          "/papers/" +
          paperId +
          "?page=" +
          m.page +
          "&mark=" +
          m.id +
          ")" +
          (m.resolved ? " (resolved)" : "") +
          "\n\n" +
          (m.quote ? "> " + m.quote.replaceAll("\n", "\n> ") + "\n\n" : "") +
          m.text,
      )
      .join("\n\n");
    download(new Blob(["# " + title + "\n\n" + md], { type: "text/markdown" }), title + ".md");
  }
  return (
    <div
      className={s.notebook}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        drop();
      }}
    >
      <div className={s.row}>
        <strong>Notebook</strong>
        <button title="Export Markdown" aria-label="Export Markdown" onClick={exportNotes}>
          <Download size={16} />
        </button>
        <button onClick={() => open()}>
          <Plus size={15} /> Note
        </button>
      </div>
      <div className={s.row}>
        <input
          type="search"
          aria-label="Search notes"
          placeholder="Search notes"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Filter notes" value={kind} onChange={(e) => filter(e.target.value)}>
          {["All", "Highlight", "Comment", "Note", "Drawing", "Bookmark"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      {!pages.length && !visible.length && (
        <p>
          {q || kind !== "All"
            ? "No matching annotations."
            : "Select a passage or drag it here to start a note."}
        </p>
      )}
      {Array.from(new Set([...visible.map((m) => m.page), ...pages]))
        .sort((a, b) => a - b)
        .map((n) => (
          <section key={n}>
            <h4>Page {n}</h4>
            {visible
              .filter((m) => m.page === n)
              .map((m) => (
                <article key={m.id}>
                  <div className={s.row}>
                    <button onClick={() => open(m)}>
                      {m.kind}
                      {m.resolved ? " · Resolved" : ""}
                      <ArrowUpRight size={13} />
                    </button>
                    {m.kind !== "Bookmark" && (
                      <button
                        aria-label="Edit"
                        title="Edit"
                        onClick={() => (legacy(m) && !m.text ? draw(n, m.id) : open(m, true))}
                      >
                        <Pencil size={14} />
                      </button>
                    )}
                    <button aria-label="Delete" title="Delete" onClick={() => remove(m)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                  {m.quote && (
                    <button
                      className={s.quote}
                      style={{ borderLeftColor: markColor(m) }}
                      onClick={() => open(m)}
                    >
                      {m.quote}
                    </button>
                  )}
                  {m.text && <Formatted text={m.text} />}
                  {(m.quote || m.text) && (
                    <button onClick={() => board(m)}>Send to research canvas</button>
                  )}
                </article>
              ))}
            {pages.includes(n) && (
              <button className={s.figure} onClick={() => draw(n)}>
                <Sketch scene={scenes[n]} mini />
                Edit drawing · p. {n}
              </button>
            )}
          </section>
        ))}
    </div>
  );
}
export const colors = ["#ffda59", "#a7e4bc", "#9acafa", "#ffb9bc", "#d5baf7"];
export function Palette({ color, choose }: { color: string; choose: (c: string) => void }) {
  return (
    <div className={s.swatches}>
      {colors.map((c, i) => (
        <button
          type="button"
          key={c}
          title={["Yellow", "Mint", "Blue", "Rose", "Lavender"][i]}
          aria-pressed={c === color}
          style={{ background: c }}
          onClick={() => choose(c)}
        />
      ))}
    </div>
  );
}
export function NoteEditor({
  paperId,
  mark,
  save,
  cancel,
  remove,
  ask,
}: {
  paperId: string;
  mark: Mark;
  save: (m: Mark) => void;
  cancel: () => void;
  remove?: () => void;
  ask: () => void;
}) {
  const key = "digest-draft-" + paperId + "-" + mark.id;
  const [text, write] = useState(() => localStorage.getItem(key) ?? mark.text);
  const [color, choose] = useState(markColor(mark)),
    [collapsed, collapse] = useState(!!mark.collapsed),
    [resolved, resolve] = useState(!!mark.resolved),
    [preview, toggle] = useState(false);
  return (
    <form
      className={s.noteForm}
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        save({
          ...mark,
          color,
          collapsed,
          resolved,
          text: text.trim(),
          updated: Date.now(),
          style: mark.quote ? mark.style || "highlight" : undefined,
        });
      }}
    >
      <div className={s.row}>
        <strong>
          {mark.kind} · p. {mark.page}
        </strong>
        <button type="button" onClick={() => toggle(!preview)}>
          {preview ? "Write" : "Preview"}
        </button>
      </div>
      {mark.quote && <blockquote>{mark.quote}</blockquote>}
      {preview ? (
        <Formatted text={text} />
      ) : (
        <textarea
          required
          autoFocus
          name="note"
          aria-label="Note text"
          placeholder="Write a note… Markdown and $math$ supported"
          value={text}
          maxLength={10000}
          onKeyDown={(e) => {
            if (e.key === "Escape") cancel();
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey))
              e.currentTarget.form?.requestSubmit();
          }}
          onChange={(e) => {
            write(e.target.value);
            storeDraft(paperId, { ...mark, color, collapsed, resolved }, e.target.value);
          }}
        />
      )}
      <div className={s.row}>
        <Palette color={color} choose={choose} />
        {mark.quote ? (
          <label>
            <input type="checkbox" checked={resolved} onChange={(e) => resolve(e.target.checked)} />{" "}
            Resolved
          </label>
        ) : (
          <label>
            <input
              type="checkbox"
              checked={collapsed}
              onChange={(e) => collapse(e.target.checked)}
            />{" "}
            Pin only
          </label>
        )}
      </div>
      <div className={s.row}>
        {remove && (
          <button type="button" aria-label="Delete note" onClick={remove}>
            <Trash2 size={15} />
          </button>
        )}
        {mark.quote && (
          <button type="button" onClick={ask}>
            Ask AI
          </button>
        )}
        <button type="button" onClick={cancel}>
          Cancel
        </button>
        <button className="primary">Save note</button>
      </div>
    </form>
  );
}
