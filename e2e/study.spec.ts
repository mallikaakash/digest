import { test, expect, type Page } from "@playwright/test";
async function add(page: Page, title: string, index = true) {
  await page.getByRole("button", { name: "Add paper" }).click();
  await page.getByRole("button", { name: "Upload PDF" }).click();
  await page.getByLabel("PDF file").setInputFiles("test/fixtures/minimal-text.pdf");
  await page.getByLabel("Title (optional)").fill(title);
  if (!index) await page.getByLabel("Index for search").uncheck();
  await page.getByRole("button", { name: "Import paper" }).click();
  await expect(page.getByRole("article").filter({ hasText: title })).toContainText(
    index ? "Ready" : "Pending",
    { timeout: 15000 },
  );
}
test("read before indexing, highlight, draw, comment and restore", async ({ page }) => {
  const title = "Canvas " + Date.now();
  await page.goto("/library");
  await add(page, title, false);
  await page.getByText(title, { exact: true }).click();
  const text = page
    .getByTestId("pdf-viewer-root")
    .getByText("Digest ingest fixture text.", { exact: true });
  await expect(text).toBeVisible({ timeout: 15000 });
  const line = await text.boundingBox();
  if (!line) throw Error("Missing text layer");
  await page.mouse.move(line.x + 2, line.y + line.height / 2);
  await page.mouse.down();
  await page.mouse.move(line.x + line.width * 0.7, line.y + line.height / 2, { steps: 14 });
  await expect(page.getByRole("button", { name: "Highlight", exact: true })).toHaveCount(0);
  await page.mouse.up();
  await expect
    .poll(() => page.evaluate(() => window.getSelection()?.toString()))
    .toContain("Digest ingest");
  expect((await text.boundingBox())?.y).toBe(line.y);
  await page.getByRole("button", { name: "Highlight", exact: true }).click();
  await expect(page.getByLabel("Drawing layer").locator("g")).toHaveCount(1);
  await text.selectText();
  await page.getByRole("button", { name: "Comment" }).click();
  await page.getByLabel("Note text").fill("Check this result");
  await page.getByText("Save note").click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByLabel("Drawing layer").locator("g")).toHaveCount(1);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(page.getByLabel("Drawing layer").locator("g")).toHaveCount(2);
  await page.getByRole("button", { name: "Box", exact: true }).click();
  const editor = page.getByLabel("Page drawing", { exact: true });
  await expect(editor.getByTestId("toolbar-rectangle")).toBeChecked({ timeout: 15000 });
  await page.mouse.move(370, 380);
  await page.mouse.down();
  await page.mouse.move(590, 510, { steps: 10 });
  await page.mouse.up();
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  const sketch = page.locator("[data-surface] > div[class*=sketch] canvas");
  await expect(sketch).toBeVisible();
  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Drawing layer").locator("g")).toHaveCount(2);
  await expect(sketch).toBeVisible();
  await expect(page.getByTitle("Check this result")).toBeVisible();
  const box = await sketch.boundingBox();
  if (!box) throw Error("Drawing not restored");
  await page.mouse.click(box.x + box.width / 2, box.y + 4);
  await expect(editor.getByTestId("strokeWidth-bold")).toBeChecked();
  await page.keyboard.press("ArrowRight");
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await page.getByTitle("Check this result").click();
  await page.getByLabel("Note text").fill("Edited comment");
  await page.getByText("Save note").click();
  await expect(page.getByTitle("Edited comment")).toBeVisible();
  await page.getByText("Index for AI").click();
  await expect(page.getByTestId("chat-composer-input")).toBeEnabled();
  await page.route("**/papers/*/chat", async (route) => {
    expect(route.request().postDataJSON().sourcePage).toBe(1);
    await route.fulfill({
      json: {
        content: "This is a test passage.",
        citations: [{ page: 1, chunkId: "a", quote: "Digest ingest fixture" }],
      },
    });
  });
  await text.selectText();
  await page.getByText("Explain here").click();
  await expect(page.getByText("This is a test passage.")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await text.selectText();
  await page.getByRole("button", { name: "Ask about selection" }).click();
  await expect(page.getByTestId("chat-composer-input")).toHaveValue(/Digest ingest/);
});
test("index, search and compare papers in the reader", async ({ page }) => {
  const title = "Comparison " + Date.now();
  await page.goto("/library");
  for (const suffix of ["A", "B"]) {
    await add(page, title + suffix);
    await page.getByLabel("Compare " + title + suffix).check();
  }
  await page.getByLabel("Search library").fill("Digest ingest fixture");
  await expect(page.getByRole("article").filter({ hasText: title + "A" })).toContainText(
    "Digest ingest fixture",
  );
  await page.getByRole("button", { name: "Compare (2/3)" }).click();
  await expect(page.getByLabel("Active paper")).toBeVisible();
  const target = await page
    .getByLabel("Active paper")
    .locator("option")
    .nth(1)
    .getAttribute("value");
  await page.route("**/sessions/*/messages", (r) =>
    r.fulfill({
      json: {
        content: "Both papers discuss the fixture.",
        citations: [
          { paperId: target, chunkId: "source", page: 1, quote: "Digest ingest fixture" },
        ],
      },
    }),
  );
  await page.getByTestId("chat-composer-input").fill("Compare these papers");
  await page.getByTestId("chat-send").click();
  await page.getByTestId("citation-chip").click();
  await expect(page.getByLabel("Active paper")).toHaveValue(target!);
  await page.route("**/quiz/generate", (r) =>
    r.fulfill({
      json: {
        quizId: "example",
        questions: [{ id: "q", prompt: "Which word?", choices: ["Digest", "Other"] }],
      },
    }),
  );
  await page.route("**/quizzes/example/submit", (r) =>
    r.fulfill({ json: { score: 1, total: 1, results: [{ questionId: "q", correct: true }] } }),
  );
  await page.getByText("Quiz", { exact: true }).click();
  await page.getByText("Generate quiz").click();
  await page.getByLabel("Digest", { exact: true }).check();
  await page.getByText("Submit answers").click();
  await expect(page.getByText("Score 1 / 1")).toBeVisible();
});
