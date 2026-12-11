import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { defineConfig } from "vitest/config";

const vitestDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "digest-vitest-data-"));

export default defineConfig({
  test: {
    environment: "node",
    fileParallelism: false,
    setupFiles: ["./vitest.setup.ts"],
    include: ["db/**/*.test.ts", "lib/**/*.test.ts"],
    env: {
      EMBEDDING_PROVIDER: "deterministic",
      DIGEST_DATA_DIR: vitestDataDir,
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});