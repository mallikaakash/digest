import { expect, test } from "@playwright/test";

import { mutationHeaders } from "./helpers";

const MINIMAL_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n",
  "utf8",
);

function collectConsoleErrors(page: import("@playwright/test").Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  return errors;
}

test.describe("library page", () => {
  test("loads without console errors", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    const response = await page.goto("/library");
    expect(response?.status()).toBe(200);
    expect(errors).toEqual([]);
  });

  test("shows seeded paper title", async ({ page, request }) => {
    const errors = collectConsoleErrors(page);
    const title = `Playwright Seed ${Date.now()}`;

    const upload = await request.post("/api/v1/papers", {
      headers: mutationHeaders(),
      multipart: {
        file: {
          name: "seed.pdf",
          mimeType: "application/pdf",
          buffer: MINIMAL_PDF,
        },
        title,
      },
    });
    expect(upload.status()).toBe(201);

    await page.goto("/library");
    await expect(page.getByTestId("paper-card-title").filter({ hasText: title })).toBeVisible();
    expect(errors).toEqual([]);
  });
});