import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "node_modules", "pdfjs-dist", "build", "pdf.worker.min.mjs");
const targetDir = path.join(root, "public");
const target = path.join(targetDir, "pdf.worker.min.mjs");

if (!fs.existsSync(source)) {
  process.exit(0);
}

fs.mkdirSync(targetDir, { recursive: true });
fs.copyFileSync(source, target);
const fonts = path.join(root, "node_modules/@excalidraw/excalidraw/dist/prod/fonts");
fs.cpSync(fonts, path.join(targetDir, "excalidraw/fonts"), { recursive: true });
fs.copyFileSync(
  path.join(root, "node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf"),
  path.join(targetDir, "article.ttf"),
);
