import { expect, test } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { mutationHeaders } from "./helpers";

test("restore a source-only guide and jump to its exact evidence without a PDF or provider", async ({
  page,
}) => {
  const hash = (value: string) => createHash("sha256").update(value).digest("hex");
  const id = randomUUID(),
    revision = hash(id),
    key = hash(id + revision + ":0").slice(0, 32);
  const quote = "The sample includes only adults.";
  const block = {
    id: key,
    location: "methods.tex:10",
    section: "Methods",
    content: "Study design. " + quote,
    page: null,
    labels: [],
    references: [],
  };
  const finding = { text: "The study covers adults.", stated: { id: key, quote } };
  const lines = JSON.stringify(block);
  const claims = JSON.stringify({
    contribution: finding,
    points: [finding],
    limitations: [finding],
    questions: [],
    version: 1,
    revision,
    provider: "offline",
    model: "Example",
    created: new Date().toISOString(),
    fingerprint: "prior",
    sections: [finding],
    coverage: [[key]],
  });
  const manifest = JSON.stringify({
    schema: 1,
    parser: 1,
    id,
    title: "Source map " + id,
    revision,
    hash: hash(lines),
    captured: new Date().toISOString(),
    format: "tex",
    gaps: [],
    blocksHash: hash(lines),
    claimsHash: hash(claims),
  });
  const secret = mutationHeaders().Authorization;
  if (secret)
    await page.addInitScript((s) => sessionStorage.setItem("digest-secret", s), secret.slice(7));
  await page.goto("/library");
  await page.getByRole("button", { name: /Add paper/ }).click();
  await page.getByRole("button", { name: "Restore index" }).click();
  await page.locator("input[name=revision]").setInputFiles(
    Object.entries({
      "manifest.json": manifest,
      "blocks.jsonl": lines,
      "claims.json": claims,
    }).map(([name, s]) => ({ name, mimeType: "application/json", buffer: Buffer.from(s) })),
  );
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/api/v1/restore") && r.request().method() === "POST",
  );
  await page.locator("form button.primary").click();
  expect((await response).status()).toBe(200);
  await page.waitForURL("**/papers/" + id);
  await expect(page.getByRole("heading", { name: "Main contribution" })).toBeVisible({
    timeout: 15000,
  });
  await page
    .getByRole("button", { name: /stated · methods.tex/ })
    .first()
    .click();
  await expect(page.locator("article mark")).toHaveText(quote);
  await page.reload();
  await expect(page.getByText("Authors’ limitations (1)")).toBeVisible();
});
