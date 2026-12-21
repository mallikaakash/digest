import { createHash } from "node:crypto";
import { getDb } from "@/db";
import type { Analysis } from "./analysis";
import type { ChunkDraft } from "@/lib/ingest/chunk";

export type Draft = ChunkDraft & {
  location: string;
  kind?: string;
  fragment?: string;
  rect?: number[];
  figure?: string;
};
export type Block = Draft & { id: string; labels: string[]; references: string[] };
export type Source = {
  format: "tex" | "html" | "xml" | "pdf";
  url: string | null;
  requested?: string;
  mime?: string;
  license?: string;
  arxiv?: string;
  gaps: string[];
  hash: string;
  revision: string;
  articleVersion?: number;
  parser: number;
  captured: string;
  blocks: Block[];
};
export const hash = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
export function buildSource(
  id: string,
  bytes: Buffer,
  meta: Omit<Source, "hash" | "revision" | "parser" | "captured" | "blocks">,
  drafts: Draft[],
): Source {
  const parser = 1,
    digest = hash(bytes),
    revision = hash(JSON.stringify([parser, digest, meta.arxiv, drafts]));
  const blocks: Block[] = [];
  for (const draft of drafts) {
    let text = draft.content.trim();
    while (text) {
      let end = 1800;
      if (text.length > end)
        end = Math.max(text.lastIndexOf(" ", end), text.lastIndexOf("\n", end)) || 1800;
      if (end < 500) end = 1800;
      const content = text.slice(0, end);
      text = text.slice(end).trimStart();
      const labels = [...content.matchAll(/\\label\{([^}]+)\}/g)].map((m) => m[1]);
      if (draft.fragment) labels.push(draft.fragment);
      const references = [...content.matchAll(/\\(?:eq|auto|c|C|page)?ref\{([^}]+)\}/g)].map(
        (m) => m[1],
      );
      const kind =
        draft.kind ||
        (/^(?:Figure|Fig\.|\\begin\{figure)/i.test(content)
          ? "figure"
          : /^(?:Table|\\begin\{tab)/i.test(content)
            ? "table"
            : /^\\(?:\[|begin\{equation)/.test(content)
              ? "math"
              : "text");
      blocks.push({
        ...draft,
        id: hash(id + revision + ":" + blocks.length).slice(0, 32),
        kind,
        content,
        labels,
        references,
      });
      if (blocks.length > 12000) throw Error("Too many source blocks.");
    }
  }
  const known = new Set(blocks.flatMap((b) => b.labels));
  const missing = new Set(blocks.flatMap((b) => b.references).filter((r) => !known.has(r)));
  if (missing.size) meta.gaps.push(missing.size + " cross-references could not be resolved.");
  if (!blocks.length) throw Error("No readable source blocks.");
  return { ...meta, parser, hash: digest, revision, captured: new Date().toISOString(), blocks };
}
export function current(id: string) {
  const row = getDb()
    .prepare("SELECT body,analysis FROM paper_sources WHERE paper_id=? AND active=1")
    .get(id) as { body: string; analysis: string | null } | undefined;
  return row
    ? {
        source: JSON.parse(row.body) as Source,
        analysis: row.analysis ? (JSON.parse(row.analysis) as Analysis) : null,
      }
    : null;
}
export function saveSource(id: string, s: Source, original?: Buffer) {
  const db = getDb();
  db.transaction(() => {
    db.prepare("UPDATE paper_sources SET active=0 WHERE paper_id=?").run(id);
    db.prepare(
      "INSERT INTO paper_sources(paper_id,revision,body) VALUES(?,?,?) ON CONFLICT(paper_id,revision) DO UPDATE SET active=1",
    ).run(id, s.revision, JSON.stringify(s));
    if (original)
      db.prepare("INSERT OR IGNORE INTO source_files(paper_id,revision,bytes) VALUES(?,?,?)").run(
        id,
        s.revision,
        original,
      );
  })();
}
