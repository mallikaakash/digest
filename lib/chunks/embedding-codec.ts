import { CHUNK_EMBEDDING_DIMENSIONS } from "./constants";

export function encodeEmbedding(vector: number[]): Buffer {
  if (vector.length !== CHUNK_EMBEDDING_DIMENSIONS) {
    throw new Error(`Expected embedding length ${CHUNK_EMBEDDING_DIMENSIONS}`);
  }
  return Buffer.from(new Float32Array(vector).buffer);
}

export function decodeEmbedding(blob: Buffer | null): number[] | null {
  if (!blob || blob.length === 0) {
    return null;
  }
  const floats = new Float32Array(blob.buffer, blob.byteOffset, blob.length / 4);
  return [...floats];
}