import { CHUNK_EMBEDDING_DIMENSIONS } from "@/lib/chunks/constants";

/** Pad or truncate provider vectors to the sqlite-vec column width, then L2-normalize. */
export function fitEmbeddingDimensions(values: number[]): number[] {
  const out = new Array<number>(CHUNK_EMBEDDING_DIMENSIONS).fill(0);
  const copyLength = Math.min(values.length, CHUNK_EMBEDDING_DIMENSIONS);
  for (let i = 0; i < copyLength; i += 1) {
    out[i] = values[i]!;
  }
  const length = Math.hypot(...out);
  if (length === 0) {
    return out;
  }
  return out.map((value) => value / length);
}