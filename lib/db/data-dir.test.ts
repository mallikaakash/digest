import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { closeSqliteDb } from "@/lib/db/sqlite/client";

import { ensureDataDir, getDataDir } from "./data-dir";

const previousDataDir = process.env.DIGEST_DATA_DIR;
const previousCwd = process.cwd();

afterEach(() => {
  closeSqliteDb();
  process.chdir(previousCwd);
  if (previousDataDir === undefined) {
    delete process.env.DIGEST_DATA_DIR;
  } else {
    process.env.DIGEST_DATA_DIR = previousDataDir;
  }
});

describe("DIGEST_DATA_DIR", () => {
  it("defaults to ./data under process.cwd and ensures directory exists", () => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "digest-cwd-")));
    process.chdir(root);
    delete process.env.DIGEST_DATA_DIR;

    expect(getDataDir()).toBe(path.join(root, "data"));
    expect(fs.existsSync(root)).toBe(true);
    expect(fs.existsSync(path.join(root, "data"))).toBe(false);

    const created = ensureDataDir();
    expect(created).toBe(path.join(root, "data"));
    expect(fs.existsSync(created)).toBe(true);
  });
});