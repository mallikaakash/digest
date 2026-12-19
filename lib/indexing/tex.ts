import { gunzipSync } from "node:zlib";
import path from "node:path";
import type { Draft } from "./source";

const max = 48 * 1024 * 1024;
function safe(name: string) {
  if (
    !name ||
    /^(\/|[a-z]:)|\\|[\x00-\x1f]|(?:^|\/)\.\.(?:\/|$)/i.test(name) ||
    name.split("/").length > 16
  )
    throw Error("Unsafe source path");
  return path.posix.normalize(name);
}
// Read regular tar members in memory. Unsupported extensions fail closed.
export function unpack(input: Buffer) {
  const data =
    input[0] === 31 && input[1] === 139 ? gunzipSync(input, { maxOutputLength: max }) : input;
  if (data.length > max) throw Error("Oversize source");
  const files = new Map<string, Buffer>();
  if (!data.subarray(0, 512).includes(0)) {
    files.set("main.tex", data);
    return files;
  }
  let offset = 0,
    count = 0;
  while (offset + 512 <= data.length) {
    const header = data.subarray(offset, offset + 512);
    if (header.every((b) => !b)) break;
    const field = (a: number, b: number) => header.toString("utf8", a, b).split("\0")[0].trim();
    const checksum = header.reduce((s, b, i) => s + (i >= 148 && i < 156 ? 32 : b), 0);
    if (++count > 2048 || checksum !== parseInt(field(148, 156), 8))
      throw Error("Invalid tar header");
    const prefix = field(345, 500);
    const name = safe((prefix ? prefix + "/" : "") + field(0, 100));
    const length = parseInt(field(124, 136), 8);
    offset += 512;
    if (
      !Number.isSafeInteger(length) ||
      length < 0 ||
      length > data.length - offset ||
      files.has(name)
    )
      throw Error("Invalid tar entry");
    if ([0, 48].includes(header[156])) files.set(name, data.subarray(offset, offset + length));
    else if (header[156] !== 53) throw Error("Unsupported tar entry");
    offset += Math.ceil(length / 512) * 512;
  }
  return files;
}
export function parseTex(files: Map<string, Buffer>) {
  const gaps = new Set<string>(),
    seen = new Set<string>(),
    drafts: Draft[] = [];
  const read = (name: string) =>
    files
      .get(name)!
      .toString("utf8")
      .replace(/(?<!\\)%[^\n]*/g, "");
  const roots = [...files.keys()].filter(
    (f) => /\.tex$/i.test(f) && /\\begin\s*\{document\}/.test(read(f)),
  );
  const root = roots.find((f) => /(^|\/)main\.tex$/i.test(f)) ?? roots[0];
  if (!root) throw Error("No TeX document");
  if (roots.length > 1) gaps.add("Multiple TeX roots. Read " + root);
  let section = "Front matter",
    ended = false;
  function visit(name: string, depth: number) {
    if (depth > 14 || seen.has(name)) {
      gaps.add("Repeated or nested include " + name);
      return;
    }
    seen.add(name);
    let line = 1;
    const text = read(name);
    for (const part of text.split(
      /(\\(?:input|include|subfile)\s*\{[^{}\n]+\}|\\(?:begin|end)\{document\}|\\(?:sub)*section\*?\{[^{}\n]+\}|\\begin\{abstract\}|\n\s*\n|(?=\\begin\{(?:table|figure|equation)\*?\}))/g,
    )) {
      if (ended) return;
      const start = line;
      line += part.split("\n").length - 1;
      const content = part.trim();
      if (!content || content === "\\begin{document}") continue;
      if (content === "\\end{document}") {
        ended = true;
        return;
      }
      const inc = content.match(/^\\(?:input|include|subfile)\s*\{([^}]+)\}$/);
      if (inc) {
        const local = safe(inc[1].trim());
        const child = [local, local + ".tex"]
          .flatMap((f) => [f, path.posix.join(path.posix.dirname(name), f)])
          .find((f) => files.has(f));
        if (child) visit(child, depth + 1);
        else gaps.add("Missing include " + local);
        continue;
      }
      if (/\\(?:input|include)\s+[^\s{]/.test(content)) gaps.add("Unresolved input in " + name);
      const heading = content.match(/^\\(?:sub)*section\*?\{(.+)\}$/);
      if (heading) {
        section = heading[1];
        continue;
      }
      if (content === "\\begin{abstract}") {
        section = "Abstract";
        continue;
      }
      for (const m of content.matchAll(/\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}/g)) {
        const asset = safe(m[1]);
        if (
          !["", ".pdf", ".png", ".jpg", ".eps", ".jpeg"].some(
            (ext) =>
              files.has(asset + ext) ||
              files.has(path.posix.join(path.posix.dirname(name), asset + ext)),
          )
        )
          gaps.add("Missing figure " + asset);
      }
      drafts.push({ section, location: name + ":" + start + "–" + line, page: null, content });
      if (drafts.length > 12000) throw Error("Too many paragraphs");
    }
  }
  visit(root, 0);
  const bib = [...files.keys()].filter((f) => /\.bbl$/i.test(f));
  if (bib.length === 1 && !seen.has(bib[0]))
    drafts.push({
      section: "References",
      location: bib[0] + ":1",
      page: null,
      content: read(bib[0]),
    });
  else if (!bib.length && drafts.some((d) => /\\bibliography\{/.test(d.content))) {
    const refs = [...files.keys()].filter((f) => /\.bib$/i.test(f));
    if (!refs.length) gaps.add("External bibliography unavailable");
    else
      for (const f of refs)
        drafts.push({
          section: "Bibliography database",
          location: f + ":1",
          page: null,
          content: read(f),
        });
  }
  if (!ended) gaps.add("Document ending missing");
  if (!drafts.length) throw Error("Empty TeX");
  return { drafts, gaps: [...gaps] };
}
