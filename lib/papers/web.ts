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
        ? url.pathname.match(/^\/(?:abs|pdf|html)\/(.+?)\/?$/)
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
async function download(url: URL, signal: AbortSignal, depth = 0): Promise<Buffer> {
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
          Accept: "text/html,application/pdf,text/plain",
          "Accept-Encoding": "identity",
        },
      },
      (res) => {
        const code = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(code) && res.headers.location) {
          res.destroy();
          try {
            resolve(download(new URL(res.headers.location, url), signal, depth + 1));
          } catch {
            reject(Error("Invalid redirect"));
          }
          return;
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
        res.on("end", () => resolve(Buffer.concat(chunks)));
      },
    );
    request.on("error", reject);
  });
}
export async function articlePdf(html: string, url: URL) {
  if (html.length > 4000000) throw Error("Article too large. Upload a PDF instead.");
  const { parseHTML } = await import("linkedom");
  const { Readability } = await import("@mozilla/readability");
  const { document } = parseHTML(html);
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
  const heading = main?.querySelector("h1")?.textContent?.trim() || title;
  const blocks = Array.from(root.querySelectorAll("h1,h2,h3,h4,p,li,pre,blockquote,figcaption,tr"))
    .filter((e) => !e.querySelector("p,li,pre,tr"))
    .map((e) => ({
      text: e.textContent?.replace(/\s+/g, " ").trim() || "",
      heading: /^H[1-4]$/i.test(e.tagName),
    }))
    .filter((b) => b.text && b.text !== heading);
  if (!blocks.length && root.textContent)
    blocks.push({ text: root.textContent.trim(), heading: false });
  if (
    blocks.map((b) => b.text).join(" ").length < 80 ||
    /^(just a moment|access denied|verify you are human)/i.test(title)
  )
    throw Error(
      "No readable article found. For sign-in or JavaScript pages, print to PDF and upload it.",
    );
  if (blocks.length > 8000 || blocks.reduce((sum, b) => sum + b.text.length, 0) > 500000)
    throw Error("Article too large. Upload a PDF instead.");
  const { PDFDocument, rgb } = await import("pdf-lib");
  const fontkit = (await import("@pdf-lib/fontkit")).default;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(heading);
  doc.setSubject(url.href);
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
  for (const block of blocks) paragraph(block.text, block.heading ? 15 : 11);
  return { title: heading, bytes: await doc.save() };
}
export async function importLink(raw: string) {
  const url = new URL(raw);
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
  const data = await download(url, AbortSignal.timeout(25000));
  const pdf = data.subarray(0, 5).toString() === "%PDF-";
  const html = data.toString("utf8");
  if (!pdf && !/<(?:html|head|body|article|main|p)[\s>]/i.test(html))
    throw Error("This link does not contain a PDF or a readable article.");
  const article = pdf
    ? {
        bytes: data,
        title: decodeURIComponent(url.pathname.split("/").pop() || url.hostname).replace(
          /\.pdf$/i,
          "",
        ),
      }
    : await articlePdf(html, url);
  const form = new FormData();
  form.set(
    "file",
    new File([new Uint8Array(article.bytes)], "article.pdf", { type: "application/pdf" }),
  );
  form.set("title", article.title);
  const result = await importPaperFromUpload(form);
  if ("paperId" in result)
    getDb().prepare("UPDATE papers SET source_url=? WHERE id=?").run(url.href, result.paperId);
  return { ...result, status: "created" };
}
