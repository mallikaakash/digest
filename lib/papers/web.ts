import { imageCandidates, loadFigures } from "./article-images";
import { buildSource, saveSource, type Draft } from "@/lib/indexing/source";
import { lookup } from "node:dns/promises";
import { get as http } from "node:http";
import { get as https } from "node:https";
import { isIP } from "node:net";
import { readFile } from "node:fs/promises";
import ipaddr from "ipaddr.js";
import { getDb } from "@/db";
import { getMaxPaperUploadBytes, importPaperFromUpload } from "./upload-pdf";
import { importPaperByArxivId } from "./import-arxiv";
import { isValidArxivId } from "@/lib/arxiv/ids";

export function paperIdentifier(url: URL) {
  const host = url.hostname.replace(/^www\./, "");
  const match =
    host === "huggingface.co"
      ? url.pathname.match(/^\/papers\/([\d.v]+)\/?$/i)
      : host === "arxiv.org" || host === "export.arxiv.org"
        ? url.pathname.match(/^\/(?:abs|pdf|html|src|e-print)\/(.+?)\/?$/)
        : null;
  const id = match?.[1].replace(/\.pdf$/, "");
  return id && isValidArxivId(id) ? id : null;
}
export function publicAddress(address: string) {
  const ip = ipaddr.parse(address);
  return (
    ip.range() === "unicast" &&
    (ip.kind() === "ipv4" || ip.match(ipaddr.parse("2000::") as ipaddr.IPv6, 3))
  );
}
function check(url: URL) {
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port)
    throw Error("Use a public HTTP or HTTPS link without credentials or custom ports.");
  url.hash = "";
}
export async function download(
  url: URL,
  signal: AbortSignal,
  depth = 0,
  retries = 1,
  limit = getMaxPaperUploadBytes(),
): Promise<{ data: Buffer; url: URL; mime: string }> {
  check(url);
  if (depth > 5) throw Error("Too many redirects.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host)
    ? [{ address: host, family: isIP(host) }]
    : await lookup(host, { all: true });
  if (!addresses.length || !addresses.every((a) => publicAddress(a.address)))
    throw Error("Only public websites can be imported.");
  const target = addresses.find((a) => a.family === 4) || addresses[0];
  // Pin the checked address for this connection. Revalidate every redirect independently.
  return new Promise((resolve, reject) => {
    const request = (url.protocol === "https:" ? https : http)(
      url,
      {
        signal,
        agent: false,
        family: target.family,
        lookup: (_host, _opts, done) => done(null, target.address, target.family),
        headers: {
          "User-Agent": "Digest/0.3 (personal research reader)",
          Accept:
            "image/png,image/jpeg,application/vnd.jats+xml,application/xml;q=0.9,text/html,application/pdf",
          "Accept-Encoding": "identity",
        },
      },
      (res) => {
        const code = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(code) && res.headers.location) {
          res.destroy();
          try {
            resolve(
              download(new URL(res.headers.location, url), signal, depth + 1, retries, limit),
            );
          } catch {
            reject(Error("Invalid redirect"));
          }
          return;
        }
        if (retries && [408, 429, 500, 502, 503, 504].includes(code)) {
          res.destroy();
          const after = res.headers["retry-after"] || "1";
          const ms = /^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after) - Date.now();
          if (ms <= 5000) {
            setTimeout(
              () => resolve(download(url, signal, depth, retries - 1, limit)),
              Math.max(300, ms),
            );
            return;
          }
        }
        if (code !== 200) {
          res.destroy();
          reject(Error("This site did not provide the page. Try uploading a saved PDF."));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("error", reject);
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > limit) {
            res.destroy(Error("Page exceeds the import limit."));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () =>
          resolve({ data: Buffer.concat(chunks), url, mime: res.headers["content-type"] || "" }),
        );
      },
    );
    request.on("error", reject);
  });
}
export async function articleText(html: string, url: URL) {
  if (html.length > 4000000) throw Error("Article too large. Upload a PDF instead.");
  const { parseHTML } = await import("linkedom");
  const { Readability } = await import("@mozilla/readability");
  const { document } = parseHTML(html);
  document
    .querySelectorAll("math[alttext]")
    .forEach((el) => (el.textContent = el.getAttribute("alttext")!));
  const title = document.title?.trim() || url.hostname;
  document
    .querySelectorAll("script,style,nav,footer,aside,iframe,form,noscript,svg,video")
    .forEach((el) => el.remove());
  const blog = url.hostname === "huggingface.co" ? document.querySelector(".blog-content") : null;
  const main =
    blog?.querySelector(":scope > .overflow-clip") ||
    blog ||
    document.querySelector("main article") ||
    document.querySelector("article,main");
  blog
    ?.querySelectorAll('[data-target="SideNavigation"],.not-prose,[aria-hidden="true"]')
    .forEach((el) => el.remove());
  const article = main || document.body;
  let root = article;
  if (!main) {
    const result = new Readability(document.cloneNode(true) as Document, {
      maxElemsToParse: 50000,
    }).parse();
    if (result?.content)
      root = parseHTML("<html><body>" + result.content + "</body></html>").document.body;
  }
  const heading =
    blog?.querySelector("h1")?.textContent?.trim() ||
    main?.querySelector("h1,article-title")?.textContent?.trim() ||
    title;
  function links(el: Element) {
    return Array.from(el.querySelectorAll("a[href]")).flatMap((a) => {
      const label = a.textContent?.replace(/\s+/g, " ").trim();
      const href = a.getAttribute("href");
      if (!label || !href || href.startsWith("#")) return [];
      try {
        const dest = new URL(href, url);
        if (
          dest.hostname === "saved.invalid" ||
          dest.username ||
          dest.password ||
          !["https:", "http:"].includes(dest.protocol)
        )
          return [];
        return [{ label, href: dest.href }];
      } catch {
        return [];
      }
    });
  }
  function figureTitle(el: Element) {
    const alt = el.getAttribute("alt")?.trim() || "";
    return "Figure " + ++imageNo + (alt && !/^thumbnail[-_ ]?\w*$/i.test(alt) ? " · " + alt : "");
  }
  let imageNo = 0;
  const blocks = Array.from(
    root.querySelectorAll(
      "h1,h2,h3,h4,h5,h6,p,li,pre,blockquote,figcaption,tr,disp-formula,sec > title,caption,img",
    ),
  )
    .filter((e) =>
      e.tagName === "IMG"
        ? !e.closest("button,nav") && e.getAttribute("width") !== "1"
        : !e.closest("td,th") && (e.tagName === "TR" || !e.querySelector("p,li,pre,tr")),
    )
    .map((e) => ({
      kind: e.tagName.toLowerCase(),
      links: links(e),
      images: e.tagName === "IMG" ? imageCandidates(e) : undefined,
      cells:
        e.tagName === "TR"
          ? Array.from(e.children).map((c) => (c.textContent || "").replace(/\s+/g, " ").trim())
          : undefined,
      header: e.tagName === "TR" && !!e.querySelector("th"),
      fragment: e.id || e.querySelector("a[id]")?.id || e.closest("[id]")?.id,
      text:
        e.tagName === "IMG"
          ? figureTitle(e)
          : e.tagName === "TR"
            ? Array.from(e.children)
                .map((c) => c.textContent?.trim())
                .join(" | ")
            : e.tagName === "PRE"
              ? e.textContent || ""
              : e.textContent?.replace(/\s+/g, " ").trim() || "",
      heading: /^(?:H[1-6]|title)$/i.test(e.tagName),
    }))
    .filter((b) => b.text && b.text !== heading && (!b.cells || b.cells.some(Boolean)));
  if (!blocks.length && root.textContent)
    blocks.push({
      text: root.textContent.trim(),
      kind: "text",
      links: [],
      images: undefined,
      cells: undefined,
      header: false,
      fragment: undefined,
      heading: false,
    });
  if (
    blocks.map((b) => b.text).join(" ").length < 80 ||
    /^(just a moment|access denied|verify you are human)/i.test(title)
  )
    throw Error(
      "No readable article found. For sign-in or JavaScript pages, print to PDF and upload it.",
    );
  if (blocks.length > 8000 || blocks.reduce((sum, b) => sum + b.text.length, 0) > 500000)
    throw Error("Article too large. Upload a PDF instead.");
  let section = heading;
  const drafts: Draft[] = blocks.map((b, i) => {
    if (b.heading) section = b.text;
    return {
      section,
      kind: b.images ? "figure" : b.kind === "tr" ? "table" : b.kind,
      fragment: b.fragment,
      content: b.text,
      page: null,
      location: (b.fragment ? "#" + b.fragment + " · " : "") + "Block " + (i + 1),
    };
  });
  if (/^(abstract|summary)$/i.test(blocks[0].text) && !blocks.slice(1).some((b) => b.heading))
    throw Error("This page contains only an abstract. Upload the full text.");
  return { heading, blocks, drafts };
}
export async function articlePdf(html: string, url: URL, fetchPublic = download, remote = true) {
  const { heading, blocks, drafts } = await articleText(html, url);
  const figures = await loadFigures(blocks, url, fetchPublic, remote),
    gaps: string[] = [];
  const { PDFDocument, rgb, PDFString } = await import("pdf-lib");
  const fontkit = (await import("@pdf-lib/fontkit")).default;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(heading);
  doc.setSubject(url.origin + url.pathname);
  const font = await doc.embedFont(await readFile(process.cwd() + "/public/article.ttf"), {
    subset: true,
  });
  const glyphs = new Set(font.getCharacterSet());
  let page = doc.addPage([612, 792]),
    y = 738;
  function reserve(height: number) {
    if (y - height < 48) {
      page = doc.addPage([612, 792]);
      y = 738;
    }
  }
  function wrap(text: string, size: number, width = 504) {
    const normalized = text.normalize("NFC");
    const clean = Array.from(normalized)
      .map((c) => (glyphs.has(c.codePointAt(0)!) ? c : " "))
      .join("");
    if (
      clean !== normalized &&
      Array.from(normalized).some((c) => /\p{L}/u.test(c) && !glyphs.has(c.codePointAt(0)!)) &&
      !gaps.includes("Some characters are only available in Read source.")
    )
      gaps.push("Some characters are only available in Read source.");
    const lines: string[] = [];
    let line = "",
      used = 0;
    for (const word of clean.match(/\S+|\s+/g) ?? []) {
      const w = font.widthOfTextAtSize(word, size);
      if (used + w > width && line) {
        lines.push(line.trimEnd());
        line = "";
        used = 0;
        if (!word.trim()) continue;
      }
      if (w <= width) {
        line += word;
        used += w;
        continue;
      }
      for (const c of word) {
        const n = font.widthOfTextAtSize(c, size);
        if (used + n > width) {
          lines.push(line);
          line = "";
          used = 0;
        }
        line += c;
        used += n;
      }
    }
    if (line) lines.push(line.trimEnd());
    return lines;
  }
  const ink = rgb(0.1, 0.12, 0.16),
    muted = rgb(0.32, 0.36, 0.42);
  function paragraph(
    text: string,
    size: number,
    code = false,
    links: { label: string; href: string }[] = [],
  ) {
    let cursor = 0;
    const spans = links.flatMap((link) => {
      const start = text.indexOf(link.label, cursor);
      if (start < 0) return [];
      cursor = start + link.label.length;
      return [{ ...link, start, end: cursor }];
    });
    cursor = 0;
    const lines = code
      ? text.split("\n").flatMap((l) => (l ? wrap(l, size, 482) : [""]))
      : wrap(text, size);
    const step = size * 1.48;
    reserve(Math.min(lines.length, 3) * step + (size >= 14 ? 38 : 0));
    const start = doc.getPageCount();
    for (const line of lines) {
      reserve(step);
      if (code)
        page.drawRectangle({
          x: 54,
          y: y - step,
          width: 504,
          height: step,
          color: rgb(0.95, 0.96, 0.97),
        });
      page.drawText(line, {
        x: code ? 64 : 54,
        y: y - size,
        font,
        size,
        color: size < 10 ? muted : ink,
      });
      const at = text.indexOf(line, cursor);
      if (at >= 0) {
        for (const span of spans) {
          const start = Math.max(0, span.start - at),
            end = Math.min(line.length, span.end - at);
          if (end <= start) continue;
          const x = 54 + font.widthOfTextAtSize(line.slice(0, start), size);
          const right = x + font.widthOfTextAtSize(line.slice(start, end), size);
          page.drawLine({
            start: { x, y: y - size - 2 },
            end: { x: right, y: y - size - 2 },
            thickness: 0.5,
            color: muted,
          });
          const link = doc.context.obj({
            Type: "Annot",
            Subtype: "Link",
            Rect: [x, y - size - 3, right, y],
            Border: [0, 0, 0],
            A: {
              S: "URI",
              URI: PDFString.of(
                span.href.replace(/[()\\]/g, (c) => "%" + c.charCodeAt(0).toString(16)),
              ),
            },
          });
          page.node.addAnnot(doc.context.register(link));
        }
        cursor = at + line.length;
      }
      y -= step;
    }
    y -= 10;
    return start;
  }
  paragraph(url.hostname, 9);
  paragraph(heading, 20);
  const embedded = new Map<string, import("pdf-lib").PDFImage>();
  for (const [i, block] of blocks.entries()) {
    const draft = drafts[i];
    if (block.heading) {
      const next = blocks[i + 1];
      if (next?.cells) reserve(132);
      else if (next?.images && figures.has(i + 1)) reserve(380);
    }
    if (block.images) {
      const fig = figures.get(i);
      if (fig) {
        try {
          let image = embedded.get(fig.digest);
          if (!image) {
            image =
              fig.format === "png" ? await doc.embedPng(fig.bytes) : await doc.embedJpg(fig.bytes);
            embedded.set(fig.digest, image);
          }
          const { width, height } = image.scaleToFit(504, 590);
          reserve(height + Math.min(80, wrap(block.text, 9).length * 14 + 24));
          draft.page = doc.getPageCount();
          draft.figure = fig.digest;
          page.drawImage(image, { x: (612 - width) / 2, y: y - height, width, height });
          y -= height + 6;
          paragraph(block.text, 9);
          continue;
        } catch {
          figures.delete(i);
        }
      }
      gaps.push(block.text.slice(0, 110) + " · image unavailable");
      draft.page = paragraph(block.text + " [image unavailable]", 9);
    } else if (block.cells) {
      const count = block.cells.length;
      const width = (n: number) =>
        count < 2 ? 504 : count === 2 ? (n === 0 ? 146 : 358) : n === 0 ? 256 : 248 / (count - 1);
      const cells = block.cells.map((v, n) => wrap(v, 9, width(n) - 14));
      const height = 12 + 13 * Math.max(1, ...cells.map((c) => c.length));
      if (height > 660 || count > 10) {
        draft.page = paragraph(block.text, 9);
        continue;
      }
      reserve(height + (block.header ? 36 : 0));
      draft.page = doc.getPageCount();
      let x = 54;
      cells.forEach((lines, n) => {
        page.drawRectangle({
          x,
          y: y - height,
          width: width(n),
          height,
          borderColor: rgb(0.81, 0.83, 0.86),
          borderWidth: 0.5,
          color: block.header ? rgb(0.91, 0.93, 0.95) : rgb(1, 1, 1),
        });
        lines.forEach((line, j) =>
          page.drawText(line, { x: x + 7, y: y - 15 - j * 13, font, size: 9, color: ink }),
        );
        x += width(n);
      });
      y -= height + (blocks[i + 1]?.cells ? 0 : 14);
    } else {
      draft.page = paragraph(
        (block.kind === "li" ? "• " : "") + block.text,
        block.heading ? 15 : block.kind === "pre" ? 9 : 11,
        block.kind === "pre",
        block.links,
      );
    }
  }
  const bytes = await doc.save();
  return { drafts, title: heading, bytes, figures, gaps };
}
export async function importLink(raw: string) {
  const url = new URL(/^10\.\d{4,9}\//.test(raw) ? "https://doi.org/" + raw : raw);
  check(url);
  // Keep old layouts and their page annotations intact when importing a richer copy.
  const existing = getDb()
    .prepare(
      `SELECT p.id FROM papers p LEFT JOIN paper_sources s ON s.paper_id=p.id AND s.active=1
    WHERE p.source_url=? AND (p.arxiv_id IS NOT NULL OR s.body IS NULL OR json_extract(s.body,'$.format')='pdf' OR json_extract(s.body,'$.articleVersion')=2)
    ORDER BY p.rowid DESC LIMIT 1`,
    )
    .get(url.href) as { id: string } | undefined;
  if (existing) return { paperId: existing.id, status: "existing" };
  const id = paperIdentifier(url);
  if (id) {
    const result = await importPaperByArxivId({ arxivId: id });
    if ("paperId" in result)
      getDb()
        .prepare("UPDATE papers SET source_url=COALESCE(source_url,?) WHERE id=?")
        .run(url.href, result.paperId);
    return result;
  }
  const resource = await download(url, AbortSignal.timeout(25000));
  const redirected = paperIdentifier(resource.url);
  if (redirected) return importPaperByArxivId({ arxivId: redirected });
  return storeArticle(resource.data, resource.url, resource.mime, url.href);
}
export async function storeArticle(
  data: Buffer,
  resolved: URL,
  mime: string,
  requested: string | null,
) {
  const url = resolved;
  const pdf = data.subarray(0, 5).toString() === "%PDF-";
  const html = data.toString("utf8");
  if (!pdf && !/<(?:html|head|body|article|main|p)[\s>]/i.test(html))
    throw Error("This link does not contain a PDF or a readable article.");
  const article = pdf
    ? {
        drafts: null,
        bytes: data,
        title: decodeURIComponent(url.pathname.split("/").pop() || url.hostname).replace(
          /\.pdf$/i,
          "",
        ),
      }
    : await articlePdf(html, resolved, download, !!requested);
  const form = new FormData();
  form.set(
    "file",
    new File([new Uint8Array(article.bytes)], "article.pdf", { type: "application/pdf" }),
  );
  form.set("title", article.title);
  const result = await importPaperFromUpload(form);
  if ("paperId" in result)
    getDb().prepare("UPDATE papers SET source_url=? WHERE id=?").run(requested, result.paperId);
  if ("paperId" in result && article.drafts) {
    const source = buildSource(
      result.paperId,
      data,
      {
        format: /xml/i.test(mime) ? "xml" : "html",
        articleVersion: 2,
        requested: requested ?? undefined,
        url: requested ? resolved.href : null,
        mime,
        gaps: article.gaps,
      },
      article.drafts,
    );
    const db = getDb();
    db.transaction(() => {
      saveSource(result.paperId, source, data);
      const insert = db.prepare("INSERT OR IGNORE INTO article_figures VALUES(?,?,?,?,?)");
      for (const fig of article.figures.values())
        insert.run(result.paperId, source.revision, fig.digest, fig.format, fig.bytes);
    })();
  }
  return { ...result, status: "created" };
}
