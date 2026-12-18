import { CHUNK_EMBEDDING_DIMENSIONS } from "@/lib/chunks/constants";
import { fitEmbeddingDimensions } from "./fit-dimensions";

// Signed feature hashing gives queries and passages a shared, offline term-frequency space.
export function termVector(text: string) {
  const terms =
    text
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? [];
  const vector = new Array<number>(CHUNK_EMBEDDING_DIMENSIONS).fill(0);
  for (const term of terms) {
    let hash = 2166136261;
    for (let i = 0; i < term.length; i++) hash = Math.imul(hash ^ term.charCodeAt(i), 16777619);
    vector[(hash >>> 0) % vector.length] += hash < 0 ? -1 : 1;
  }
  return fitEmbeddingDimensions(vector.map((n) => Math.sign(n) * Math.log1p(Math.abs(n))));
}
