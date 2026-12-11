import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { ensureDataDir, getSqliteDbFilePath } from "@/lib/db/data-dir";

import { closeSqliteDb } from "./client";
import { checkSqliteHealth } from "./health";

const previousDataDir = process.env.DIGEST_DATA_DIR;

afterEach(() => {
  closeSqliteDb();
  if (previousDataDir === undefined) {
    delete process.env.DIGEST_DATA_DIR;
  } else {
    process.env.DIGEST_DATA_DIR = previousDataDir;
  }
});

describe("SQLite health", () => {
  it("reports ok when digest.db exists under DIGEST_DATA_DIR", () => {
    process.env.DIGEST_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "digest-health-"));
    ensureDataDir();

    const health = checkSqliteHealth();
    expect(health.ok).toBe(true);
    expect(fs.existsSync(getSqliteDbFilePath())).toBe(true);
  });
});