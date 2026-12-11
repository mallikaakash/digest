import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    fileParallelism: false,
    include: ["db/**/*.test.ts", "lib/**/*.test.ts"],
    env: {
      EMBEDDING_PROVIDER: "deterministic",
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});