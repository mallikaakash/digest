import fs from "node:fs";
import path from "node:path";

const DEFAULT_DATA_DIR_NAME = "data";

export function getDataDir(): string {
  const fromEnv = process.env.DIGEST_DATA_DIR?.trim();
  if (fromEnv) {
    return path.resolve(fromEnv);
  }
  return path.resolve(process.cwd(), DEFAULT_DATA_DIR_NAME);
}

/** Creates the data directory if missing; returns the absolute path. */
export function ensureDataDir(): string {
  const dir = getDataDir();
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getSqliteDbFilePath(): string {
  return path.join(getDataDir(), "digest.db");
}