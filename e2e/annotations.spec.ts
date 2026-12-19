import { test, expect, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { readFile } from "node:fs/promises";

async function paper(page: Page, name: string) {
  const doc = await PDFDocument.create(),
    font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 3; i++) {
    const sheet = doc.addPage([600, 800]);
    sheet.drawText("Local experiments " + i, { x: 48, y: 658, size: 14, font });
    sheet.drawText("Read this next line.", { x: 48, y: 636, size: 14, font });
    sheet.drawText("Other column", { x: 320, y: 658, size: 14, font });
    sheet.drawRectangle({ x: 48, y: 530, width: 110, height: 70 });
  }
  const res = await page.request.post("/api/v1/papers", {
    multipart: {
      title: name,
      file: {
        name: "columns.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(await doc.save()),
      },
    },
  });
  expect(res.status()).toBe(201);
  const { id } = await res.json();
  await page.goto("/papers/" + id);
  await expect(page.getByText("Local experiments 1", { exact: true })).toBeVisible({
    timeout: 30000,
  });
  return id;
}

test("continuous pages, zoom, note drafts and PDF and Markdown copies", async ({ page }) => {
  test.setTimeout(90000);
  await paper(page, "Notebook test");
  await page.getByLabel("Next page").click();
  await expect(page.getByLabel("Page number")).toHaveValue("2");
  await page.getByLabel("Zoom in").click();
  const text = page.getByText("Local experiments 2", { exact: true });
  await expect(text).toBeInViewport();
  const a = (await text.boundingBox())!;
  const b = (await page
    .locator('[data-text="2"]')
    .getByText("Read this next line.")
    .boundingBox())!;
  await page.mouse.move(a.x + 1, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 1, b.y + b.height / 2, { steps: 15 });
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "Underline", exact: true })).toBeVisible();
  const selected = await page.evaluate(() => getSelection()?.toString());
  expect(selected).toContain("experiments 2");
  expect(selected).toContain("next line");
  expect(selected).not.toContain("Other column");
  await page.getByRole("button", { name: "Underline", exact: true }).click();
  await expect(page.locator('[data-surface="2"] g[data-mark] path')).toHaveCount(2);
  await page.getByRole("button", { name: "Note", exact: true }).click();
  await page.mouse.click(a.x + 120, a.y + 170);
  const saved = page.waitForResponse(
    (r) => r.url().includes("annotations?draft=1") && r.request().method() === "PUT" && r.ok(),
  );
  await page.getByLabel("Note text").fill("Check **weight** and $x^2$");
  await saved;
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByText("Resume unfinished note").click();
  await expect(page.getByLabel("Note text")).toHaveValue("Check **weight** and $x^2$");
  await page.getByText("Save note").click();
  await page.getByText("Notes", { exact: true }).click();
  await page.getByLabel("Search notes").fill("weight");
  await expect(page.locator("article .katex")).toHaveCount(1);
  await expect(page.locator("article")).toHaveCount(1);
  const [md] = await Promise.all([
    page.waitForEvent("download"),
    page.getByLabel("Export Markdown").click(),
  ]);
  expect(await readFile(await md.path(), "utf8")).toContain("**weight**");
  const [copy] = await Promise.all([
    page.waitForEvent("download"),
    page.getByLabel("Export annotated PDF").click(),
  ]);
  expect((await PDFDocument.load(await readFile(await copy.path()))).getPageCount()).toBe(4);
});

test("editable text, linked excerpts and clipped figures persist across papers", async ({
  page,
}) => {
  test.setTimeout(90000);
  const id = await paper(page, "Source A");
  const url = "/api/v1/canvases?scope=";
  const scene = async (scope: string, n: number) =>
    (await (await page.request.get(url + scope)).json())[n];
  const done = async () => {
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(page.getByRole("button", { name: "Done", exact: true })).toHaveCount(0);
  };
  await page.getByLabel("Text box", { exact: true }).click();
  await expect(page.getByTestId("toolbar-text")).toBeChecked({ timeout: 15000 });
  await page.mouse.click(440, 374);
  await page.keyboard.type("A diagram label");
  await page.keyboard.press("Escape");
  await done();
  expect((await scene(id, 1)).elements[0].text).toBe("A diagram label");
  await page.getByText("Local experiments 1", { exact: true }).selectText();
  await page.getByLabel("More actions", { exact: true }).click();
  await page.getByText("Send to research canvas").click();
  await done();
  const board = await scene("library", 0);
  expect(board.elements.at(-1).customData.paper).toBe(id);
  await page.getByLabel("Clip figure", { exact: true }).click();
  const rect = (await page.getByText("Local experiments 1", { exact: true }).boundingBox())!;
  await page.mouse.move(rect.x, rect.y + 90);
  await page.mouse.down();
  await page.mouse.move(rect.x + 160, rect.y + 185, { steps: 10 });
  await page.mouse.up();
  await expect(page.locator(".excalidraw canvas").first()).toBeVisible();
  await done();
  const updated = await scene("library", 0);
  expect(updated.elements.at(-1).type).toBe("image");
  expect(Object.keys(updated.files).length).toBeGreaterThan(0);
  const conflict = await page.request.put(url + "library", { data: { ...board, page: 0 } });
  expect(conflict.status()).toBe(409);
  await paper(page, "Source B");
  await page.getByText("Research canvas", { exact: true }).click();
  await expect(page.locator(".excalidraw canvas").first()).toBeVisible();
  await done();
  const reopened = await scene("library", 0);
  expect(
    reopened.elements.some((el: { customData?: { paper: string } }) => el.customData?.paper === id),
  ).toBe(true);
  expect(Object.keys(reopened.files)).toEqual(Object.keys(updated.files));
});

test("legacy drawing conversion, margin typing and editable scene download", async ({ page }) => {
  test.setTimeout(90000);
  const id = await paper(page, "Legacy drawings");
  const original = {
    id: "old-box",
    page: 1,
    kind: "Box",
    color: "#123456",
    points: [
      [290, 340],
      [410, 490],
    ],
    quote: "",
    text: "",
  };
  expect(
    (await page.request.put("/api/v1/papers/" + id + "/annotations", { data: original })).ok(),
  ).toBeTruthy();
  await page.reload();
  await page.locator('[data-mark="old-box"] rect').click({ position: { x: 1, y: 45 } });
  await expect(page.getByTestId("strokeWidth-bold")).toBeVisible({ timeout: 15000 });
  await page.keyboard.press("ArrowRight");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator('[data-surface="1"] > div[class*=sketch] canvas')).toBeVisible();
  await page.getByRole("button", { name: "Canvas", exact: true }).click();
  const bounds = (await page.locator('[data-surface="1"]').boundingBox())!;
  await page.mouse.dblclick(bounds.x + bounds.width * 0.8, bounds.y + 210);
  const note = page.getByLabel("Margin text");
  await expect(note).toBeVisible({ timeout: 6000 });
  await note.fill("Margin text example");
  await note.press("Enter");
  await expect(note).toHaveCount(0);
  const [save] = await Promise.all([
    page.waitForEvent("download"),
    page.getByLabel("Export drawing").selectOption("excalidraw"),
  ]);
  const output = JSON.parse(await readFile(await save.path(), "utf8"));
  expect(output.elements.find((e: { id: string }) => e.id === "old-box").x).toBeGreaterThan(290);
  expect(output.elements.at(-1).text).toBe("Margin text example");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("button", { name: "Done", exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.locator('[data-surface="1"] > div[class*=sketch] canvas')).toBeVisible();
  await expect(page.getByRole("button", { name: "Canvas", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("zoom holds the right column and the reader resumes on the saved page", async ({ page }) => {
  await paper(page, "Right column");
  const sheet = page.locator('[data-page="1"]').first();
  const before = (await sheet.boundingBox())!;
  const x = before.x + before.width * 0.8,
    y = before.y + 120;
  await sheet.evaluate(
    (el, { x, y }) =>
      el.dispatchEvent(
        new WheelEvent("wheel", {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: y,
          ctrlKey: true,
          deltaY: -40,
        }),
      ),
    { x, y },
  );
  await expect
    .poll(async () => (await sheet.boundingBox())!.width)
    .toBeGreaterThan(before.width * 1.3);
  const after = (await sheet.boundingBox())!;
  expect(Math.abs(after.x + after.width * 0.8 - x)).toBeLessThan(3);
  expect(Math.abs(after.y + (120 * after.height) / before.height - y)).toBeLessThan(3);
  await page.getByTitle("Fit width").click();
  const saved = page.waitForResponse(
    (r) => r.url().endsWith("/progress") && r.request().postDataJSON()?.page === 2 && r.ok(),
  );
  await page.getByLabel("Next page").click();
  await saved;
  await page.reload();
  await expect(page.getByLabel("Page number")).toHaveValue("2");
});
