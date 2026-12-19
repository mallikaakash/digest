import { getDb } from "@/db";
import { insertChunks } from "@/lib/chunks/repository";
import { saveSource, hash, type Block, type Source } from "./source";
import { anchors, verifyReport, type Analysis, type Finding } from "./analysis";
import { isValidArxivId } from "@/lib/arxiv/ids";

export function archiveUrl(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    return url.origin + url.pathname;
  } catch {
    return null;
  }
}

export function indexFiles(
  { source, analysis }: { source: Source; analysis: Analysis | null },
  title: string,
  id: string,
) {
  const { blocks, ...meta } = source;
  const prefix = "revisions/" + source.revision + "/";
  const lines = blocks.map((b) => JSON.stringify(b)).join("\n");
  const claims = JSON.stringify(analysis, null, 2);
  const manifest = {
    ...meta,
    url: archiveUrl(meta.url),
    requested: archiveUrl(meta.requested) ?? undefined,
    id,
    title,
    schema: 1,
    blocksHash: hash(lines),
    claimsHash: hash(claims),
  };
  const escape = (s: string) => s.replace(/[\\`*_{}[\]()<>!#|~]/g, "\\$&").replace(/\s+/g, " ");
  const rows = (list: Finding[]) =>
    list
      .map(
        (f) =>
          "- " +
          escape(f.text) +
          "\n" +
          anchors(f)
            .map(
              (a) =>
                "  - " +
                escape(blocks.find((b) => b.id === a.id)!.location) +
                " · " +
                a.id +
                " · " +
                escape(a.quote),
            )
            .join("\n"),
      )
      .join("\n");
  const guide = [
    "# " + escape(title),
    analysis ? escape(analysis.model) + " · " + analysis.created : "Local text index",
    ...source.gaps.map(escape),
    analysis
      ? rows([analysis.contribution, ...analysis.points])
      : [...new Set(blocks.map((b) => b.section || b.location))].map(escape).join("\n\n"),
    "[Limitations and review](review.md)",
  ].join("\n\n");
  const review = analysis
    ? [
        "# Authors’ limitations",
        rows(analysis.limitations),
        "# Reviewer questions",
        ...analysis.questions.map((q) =>
          [rows([q]), escape(q.reason), escape(q.check)].join("\n\n"),
        ),
      ].join("\n\n")
    : "Analysis pending";
  return Object.entries({
    "manifest.json": JSON.stringify(manifest, null, 2),
    "blocks.jsonl": lines,
    "claims.json": claims,
    "guide.md": guide,
    "review.md": review,
  }).map(([name, text]) => ({ name: prefix + name, bytes: Buffer.from(text) }));
}
export function restoreIndex(manifest: string, lines: string, claims: string) {
  const m = JSON.parse(manifest);
  const valid = (s: unknown): s is string => typeof s === "string" && s.length <= 8192;
  const strings = (v: unknown) => Array.isArray(v) && v.every(valid);
  if (
    m.schema !== 1 ||
    m.parser !== 1 ||
    !valid(m.id) ||
    !/^[-a-f0-9]{36}$/.test(m.id) ||
    !valid(m.title) ||
    !valid(m.revision) ||
    !/^([a-f0-9]{64})$/.test(m.revision) ||
    !["pdf", "tex", "html", "xml"].includes(m.format) ||
    !strings(m.gaps) ||
    m.blocksHash !== hash(lines) ||
    m.claimsHash !== hash(claims) ||
    (m.arxiv !== undefined && (!valid(m.arxiv) || !isValidArxivId(m.arxiv)))
  )
    throw Error("Invalid manifest");
  const blocks: Block[] = lines.split("\n").map((line, i) => {
    const b = JSON.parse(line);
    if (
      b.id !== hash(m.id + m.revision + ":" + i).slice(0, 32) ||
      !valid(b.content) ||
      !b.content.trim() ||
      !valid(b.location) ||
      !(b.section === null || valid(b.section)) ||
      !(b.page === null || (Number.isSafeInteger(b.page) && b.page > 0)) ||
      !strings(b.labels) ||
      !strings(b.references)
    )
      throw Error("Invalid block");
    return {
      id: b.id,
      content: b.content,
      location: b.location,
      section: b.section,
      page: b.page,
      labels: b.labels,
      references: b.references,
      rect:
        Array.isArray(b.rect) &&
        b.rect.length === 4 &&
        b.rect.every((v: unknown) => typeof v === "number" && v >= 0 && v <= 1)
          ? b.rect
          : undefined,
      kind: valid(b.kind) ? b.kind : "text",
    };
  });
  if (!blocks.length || blocks.length > 12000) throw Error("Invalid block count");
  const source: Source = {
    blocks,
    parser: 1,
    revision: m.revision,
    format: m.format,
    arxiv: m.arxiv,
    gaps: m.gaps,
    url: archiveUrl(m.url),
    requested: archiveUrl(m.requested) ?? undefined,
    mime: valid(m.mime) ? m.mime : undefined,
    hash: String(m.hash),
    captured: String(m.captured),
  };
  const a = JSON.parse(claims) as Analysis | null;
  if (a) {
    if (
      a.revision !== source.revision ||
      a.version !== 1 ||
      !valid(a.provider) ||
      !valid(a.model) ||
      !Array.isArray(a.coverage) ||
      !a.coverage.every(strings) ||
      JSON.stringify(a.coverage.flat()) !== JSON.stringify(blocks.map((b) => b.id)) ||
      !Array.isArray(a.sections) ||
      a.sections.length !== a.coverage.length
    )
      throw Error("Invalid coverage");
    if (!valid(a.created) || !valid(a.fingerprint)) throw Error("Invalid provenance");
    verifyReport(a, blocks);
    a.sections.forEach((f, i) =>
      verifyReport(
        { ...a, contribution: f, points: [f], limitations: [], questions: [] },
        blocks.filter((b) => a.coverage[i].includes(b.id)),
      ),
    );
  }
  const db = getDb();
  db.transaction(() => {
    db.prepare(
      "INSERT INTO papers(id,title,source,arxiv_id,ingest_status) VALUES(?,?,?,?,'ready')",
    ).run(m.id, m.title, m.arxiv ? "arxiv" : "upload", m.arxiv ?? null);
    db.prepare("UPDATE papers SET source_url=? WHERE id=?").run(
      source.requested || source.url,
      m.id,
    );
    saveSource(m.id, source);
    if (a) db.prepare("UPDATE paper_sources SET analysis=? WHERE paper_id=?").run(claims, m.id);
    insertChunks(blocks.map((b) => ({ ...b, paperId: m.id })));
  })();
  return m.id as string;
}
