import { hash } from "@/lib/indexing/source";
import type { download } from "./web";

export type Figure = { bytes: Buffer; format: "png" | "jpg"; digest: string };
const maxBytes = 8 * 1024 * 1024;
function inspect(bytes: Buffer): Figure {
  if (bytes.length > maxBytes) throw Error("Image too large");
  let width = 0,
    height = 0,
    format: "png" | "jpg";
  if (bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") {
    format = "png";
    width = bytes.readUInt32BE(16);
    height = bytes.readUInt32BE(20);
  } else if (bytes.readUInt16BE(0) === 0xffd8) {
    format = "jpg";
    for (let i = 2; i + 9 < bytes.length;) {
      if (bytes[i++] !== 255) break;
      while (bytes[i] === 255) i++;
      const marker = bytes[i++];
      if ([192, 193, 194].includes(marker)) {
        height = bytes.readUInt16BE(i + 3);
        width = bytes.readUInt16BE(i + 5);
        break;
      }
      const length = bytes.readUInt16BE(i);
      if (length < 2) break;
      i += length;
    }
  } else throw Error("Unsupported image format");
  if (Math.min(width, height) < 8 || width * height > 16000000)
    throw Error("Invalid image dimensions");
  return { bytes, format, digest: hash(bytes) };
}
export function imageCandidates(img: Element) {
  const set = img.getAttribute("data-srcset") || img.getAttribute("srcset") || "";
  const sizes = set
    .split(",")
    .map((s) => s.trim().split(/\s+/))
    .filter((a) => a[0] && a[1])
    .sort((a, b) => parseFloat(b[1]) - parseFloat(a[1]));
  return [
    ...new Set(
      [
        img.getAttribute("data-src"),
        img.getAttribute("data-original"),
        sizes[0]?.[0],
        img.getAttribute("src"),
      ].filter((s): s is string => !!s),
    ),
  ].slice(0, 3);
}
export async function loadFigures(
  blocks: { images?: string[] }[],
  base: URL,
  fetchPublic: typeof download,
  remote: boolean,
) {
  const results = new Map<number, Figure>();
  const cache = new Map<string, Promise<Figure>>();
  const deadline = AbortSignal.timeout(45000);
  let remaining = 24 * 1024 * 1024,
    pixels = 0;
  async function read(value: string) {
    let bytes: Buffer;
    if (/^data:image\/(png|jpeg);base64,/i.test(value))
      bytes = Buffer.from(value.slice(value.indexOf(",") + 1), "base64");
    else {
      if (!remote) throw Error("Offline upload");
      const url = new URL(value, base);
      if (base.protocol === "https:" && url.protocol !== "https:") throw Error("Insecure image");
      bytes = (
        await fetchPublic(
          url,
          AbortSignal.any([deadline, AbortSignal.timeout(12000)]),
          0,
          1,
          maxBytes,
        )
      ).data;
    }
    remaining -= bytes.byteLength;
    if (remaining < 0) throw Error("Article image budget exceeded");
    const figure = inspect(bytes);
    if (figure.format === "png") pixels += bytes.readUInt32BE(16) * bytes.readUInt32BE(20);
    if (pixels > 48000000) throw Error("Image pixel budget exceeded");
    return figure;
  }
  const work = blocks
    .map((b, i) => ({ i, images: b.images }))
    .filter((b) => b.images)
    .slice(0, 32);
  async function worker() {
    while (work.length && !deadline.aborted && remaining > 0) {
      const item = work.shift()!;
      for (const value of item.images ?? []) {
        try {
          if (!cache.has(value)) cache.set(value, read(value));
          results.set(item.i, await cache.get(value)!);
          break;
        } catch {
          continue;
        }
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return results;
}
