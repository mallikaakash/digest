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
          Accept: "application/vnd.jats+xml,application/xml;q=0.9,text/html,application/pdf",
          "Accept-Encoding": "identity",
        },
      },
      (res) => {
        const code = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(code) && res.headers.location) {
          res.destroy();
          try {
            resolve(download(new URL(res.headers.location, url), signal, depth + 1, retries));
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
            setTimeout(() => resolve(download(url, signal, depth, retries - 1)), Math.max(300, ms));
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
          if (size > getMaxPaperUploadBytes()) {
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
  document
    .querySelectorAll("img[alt]")
    .forEach((el) =>
      el.replaceWith(document.createTextNode(" [Image: " + el.getAttribute("alt") + "] ")),
    );
  const title = document.title?.trim() || url.hostname;
  document
    .querySelectorAll("script,style,nav,footer,aside,iframe,form,noscript,svg,video")
    .forEach((el) => el.remove());
  const main = document.querySelector("article,main");
  const article = main || document.body;
  let root = article;
  if (!main) {
    const result = new Readability(document.cloneNode(true) as Document, {
      maxElemsToParse: 50000,
    }).parse();
    if (result?.content)
      root = parseHTML("<html><body>" + result.content + "</body></html>").document.body;
  }
  const heading = main?.querySelector("h1,article-title")?.textContent?.trim() || title;
  const blocks = Array.from(
    root.querySelectorAll(
      "h1,h2,h3,h4,h5,h6,p,li,pre,blockquote,figcaption,tr,disp-formula,sec > title,caption",
    ),
  )
    .filter((e) => !e.closest("td,th") && (e.tagName === "TR" || !e.querySelector("p,li,pre,tr")))
    .map((e) => ({
      kind: e.tagName.toLowerCase(),
      fragment: e.id || e.closest("[id]")?.id,
      text:
        e.tagName === "TR"
          ? Array.from(e.children)
              .map((c) => c.textContent?.trim())
              .join(" | ")
          : e.tagName === "PRE"
            ? e.textContent || ""
            : e.textContent?.replace(/\s+/g, " ").trim() || "",
      heading: /^(?:H[1-6]|title)$/i.test(e.tagName),
    }))
    .filter((b) => b.text && b.text !== heading);
  if (!blocks.length && root.textContent)
    blocks.push({
      text: root.textContent.trim(),
      kind: "text",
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
      kind: b.kind === "tr" ? "table" : b.kind,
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
export async function articlePdf(html: string, url: URL) {
  const { heading, blocks, drafts } = await articleText(html, url);
  const { PDFDocument, rgb } = await import("pdf-lib");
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
  function paragraph(text: string, size: number) {
    if (
      Array.from(text.normalize("NFC")).some(
        (c) => /\p{L}/u.test(c) && !glyphs.has(c.codePointAt(0)!),
      )
    )
      throw Error("This article uses unsupported characters. Print it to PDF and upload it.");
    const clean = Array.from(text.normalize("NFC"))
      .map((c) => (glyphs.has(c.codePointAt(0)!) ? c : " "))
      .join("");
    const color = size > 12 ? rgb(0.1, 0.22, 0.36) : rgb(0.12, 0.12, 0.14);
    function draw(line: string) {
      if (y < 54) {
        page = doc.addPage([612, 792]);
        y = 738;
      }
      page.drawText(line, { x: 54, y, font, size, color });
      y -= size * 1.5;
    }
    let line = "",
      width = 0;
    for (const word of clean.split(/\s+/)) {
      const w = font.widthOfTextAtSize(word + " ", size);
      if (width + w > 504 && line) {
        draw(line);
        line = "";
        width = 0;
      }
      if (w > 504) {
        for (const c of word) {
          const cw = font.widthOfTextAtSize(c, size);
          if (width + cw > 504) {
            draw(line);
            line = "";
            width = 0;
          }
          line += c;
          width += cw;
        }
        line += " ";
        width += font.widthOfTextAtSize(" ", size);
      } else {
        line += word + " ";
        width += w;
      }
    }
    if (line.trim()) draw(line);
    y -= 10;
  }
  paragraph(url.hostname, 10);
  paragraph(heading, 20);
  for (const [i, block] of blocks.entries()) {
    drafts[i].page = doc.getPageCount() + (y < 54 ? 1 : 0);
    paragraph(block.text, block.heading ? 15 : 11);
  }
  return { drafts, title: heading, bytes: await doc.save() };
}
export async function importLink(raw: string) {
  const url = new URL(/^10\.\d{4,9}\//.test(raw) ? "https://doi.org/" + raw : raw);
  check(url);
  const existing = getDb().prepare("SELECT id FROM papers WHERE source_url=?").get(url.href) as
    { id: string } | undefined;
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
  let rendered;
  if (!pdf) {
    try {
      rendered = await articlePdf(html, resolved);
    } catch (e) {
      if (!(e instanceof Error) || !e.message.includes("unsupported characters")) throw e;
      const { drafts, heading } = await articleText(html, resolved);
      const { insertPaper, deletePaperById } = await import("./repository");
      const paper = insertPaper({ title: heading, source: "upload" });
      try {
        saveSource(
          paper.id,
          buildSource(
            paper.id,
            data,
            {
              format: "html",
              mime,
              url: requested ? resolved.href : null,
              gaps: ["Reading copy unavailable for this script. Original text retained."],
            },
            drafts,
          ),
          data,
        );
        getDb().prepare("UPDATE papers SET source_url=? WHERE id=?").run(requested, paper.id);
        return { paperId: paper.id, status: "created" };
      } catch (err) {
        deletePaperById(paper.id);
        throw err;
      }
    }
  }
  const article = pdf
    ? {
        drafts: null,
        bytes: data,
        title: decodeURIComponent(url.pathname.split("/").pop() || url.hostname).replace(
          /\.pdf$/i,
          "",
        ),
      }
    : rendered!;
  const form = new FormData();
  form.set(
    "file",
    new File([new Uint8Array(article.bytes)], "article.pdf", { type: "application/pdf" }),
  );
  form.set("title", article.title);
  const result = await importPaperFromUpload(form);
  if ("paperId" in result)
    getDb().prepare("UPDATE papers SET source_url=? WHERE id=?").run(requested, result.paperId);
  if ("paperId" in result && article.drafts)
    saveSource(
      result.paperId,
      buildSource(
        result.paperId,
        data,
        {
          format: /xml/i.test(mime) ? "xml" : "html",
          requested: requested ?? undefined,
          url: requested ? resolved.href : null,
          mime,
          gaps: [],
        },
        article.drafts,
      ),
      data,
    );
  return { ...result, status: "created" };
}
