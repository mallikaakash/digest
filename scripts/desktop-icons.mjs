import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

// Reuse Next's image renderer, including with pnpm's isolated node_modules.
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
function render(size) {
  return sharp("app/icon.svg", { density: 1440 }).resize(size, size).png();
}

export async function buildMacIcon(stage, resources) {
  const dir = path.join(stage, "Digest.iconset");
  mkdirSync(dir, { recursive: true });
  for (const points of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const size = points * scale;
      // Leave space around the rounded tile to match the macOS Dock grid.
      const padding = Math.round(size * 0.1);
      const filename = `icon_${points}x${points}${scale === 2 ? "@2x" : ""}.png`;
      await render(size - padding * 2)
        .extend({ top: padding, bottom: padding, left: padding, right: padding, background: "#0000" })
        .toFile(path.join(dir, filename));
    }
  }
  execFileSync("iconutil", ["-c", "icns", dir, "-o", path.join(resources, "Digest.icns")]);
}

export async function buildWindowsIcon(root) {
  // ICO directory followed by a PNG for each shell display size.
  const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
  const directory = Buffer.alloc(6 + 16 * sizes.length);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(sizes.length, 4);
  const images = [];
  let offset = directory.length;
  for (const size of sizes) {
    const png = await render(size).toBuffer();
    const entry = 6 + images.length * 16;
    directory[entry] = directory[entry + 1] = size === 256 ? 0 : size;
    directory.writeUInt16LE(1, entry + 4);
    directory.writeUInt16LE(32, entry + 6);
    directory.writeUInt32LE(png.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    images.push(png);
    offset += png.length;
  }
  writeFileSync(path.join(root, "Digest.ico"), Buffer.concat([directory, ...images]));
}
