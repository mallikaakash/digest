import { execSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.join(process.cwd());

describe("verify.sh typecheck gate", () => {
  it("fails when TypeScript reports errors (same command as verify.sh step 1)", () => {
    expect(() => {
      execSync("pnpm exec tsc --noEmit -p test/fixtures/tsc-fail/tsconfig.json", {
        cwd: ROOT,
        stdio: "pipe",
      });
    }).toThrow();
  });

  it("passes on the main project tsconfig", () => {
    expect(() => {
      execSync("pnpm exec tsc --noEmit", { cwd: ROOT, stdio: "pipe" });
    }).not.toThrow();
  }, 60000);
});
