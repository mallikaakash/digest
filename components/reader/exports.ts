import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Mark } from "@/lib/annotations";
import { W, paint } from "./pdf-page";
import { download, fromLegacy, preview, type Scenes } from "./scenes";

export async function annotated(
  pdf: PDFDocumentProxy,
  marks: Mark[],
  scenes: Scenes,
  title: string,
) {
  const { PDFDocument, degrees } = await import("pdf-lib");
  const doc = await PDFDocument.load(await pdf.getData());
  const pages = doc.getPages();
  for (const [index, page] of pages.entries()) {
    const n = index + 1,
      entries = marks.filter((m) => m.page === n);
    if (!entries.length && !scenes[n]?.elements.length) continue;
    const { x, y, width, height } = page.getCropBox(),
      angle = (page.getRotation().angle + 360) % 360;
    const rotated = angle === 90 || angle === 270;
    const w = rotated ? height : width,
      h = rotated ? width : height;
    const canvas = document.createElement("canvas");
    canvas.width = 2 * W;
    canvas.height = Math.ceil((2 * W * h) / w);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(2, 2);
    paint(ctx, entries);
    const scene = scenes[n] || { elements: await fromLegacy(entries), files: {}, revision: 0 };
    const image = scene.elements.length ? await preview(scene) : null;
    if (image) ctx.drawImage(image.canvas, image.x, image.y, image.w, image.h);
    const notes = entries.filter((m) => m.text);
    ctx.font = "bold 13px sans-serif";
    notes.forEach((m, i) => {
      const [a, b] = m.points[0];
      const left = Math.min(W - 26, m.quote ? W - 26 : a);
      ctx.fillStyle = "#ffe078";
      ctx.fillRect(left, b, 25, 20);
      ctx.fillStyle = "#161616";
      ctx.fillText(String(i + 1), left + 4, b + 15);
    });
    const overlay = await doc.embedPng(canvas.toDataURL());
    page.drawImage(overlay, {
      x: x + ([90, 180].includes(angle) ? width : 0),
      y: y + ([180, 270].includes(angle) ? height : 0),
      width: w,
      height: h,
      rotate: degrees(angle),
    });
    // Put full notes and overflow sketches on a companion sheet. Keep original page numbering stable.
    const outside =
      image &&
      (image.x < 0 || image.x + image.w > W || image.y < 0 || image.y + image.h > (W * h) / w);
    if (!notes.length && !outside) continue;
    const sheet = document.createElement("canvas");
    sheet.width = 1400;
    sheet.height = 1900;
    const c = sheet.getContext("2d")!;
    let top = 0;
    function start() {
      c.fillStyle = "white";
      c.fillRect(0, 0, 1400, 1900);
      c.fillStyle = "#191919";
      c.font = "bold 34px sans-serif";
      c.fillText("Notes · p. " + n, 80, 92);
      top = 165;
      c.font = "24px sans-serif";
    }
    async function commit() {
      const embedded = await doc.embedPng(sheet.toDataURL());
      doc.addPage([700, 950]).drawImage(embedded, { width: 700, height: 950 });
    }
    start();
    if (outside && image) {
      const scale = Math.min(1220 / image.w, 990 / image.h);
      c.drawImage(image.canvas, 80, top, image.w * scale, image.h * scale);
      top += image.h * scale + 70;
    }
    for (const [i, m] of notes.entries()) {
      const lines: string[] = [];
      for (const para of (i + 1 + ". " + (m.quote ? "“" + m.quote + "”\n" : "") + m.text).split(
        "\n",
      )) {
        let line = "";
        for (const char of para) {
          if (c.measureText(line + char).width > 1210) {
            lines.push(line);
            line = "";
          }
          line += char;
        }
        lines.push(line);
      }
      for (const line of lines) {
        if (top > 1810) {
          await commit();
          start();
        }
        c.fillText(line, 80, top);
        top += 34;
      }
      top += 35;
    }
    await commit();
  }
  download(
    new Blob([new Uint8Array(await doc.save())], { type: "application/pdf" }),
    title + " — annotated.pdf",
  );
}
