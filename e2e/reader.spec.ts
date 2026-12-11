import { expect, test } from "@playwright/test";
import path from "node:path";
import fs from "node:fs/promises";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");

test.describe("paper reader", () => {
  test("renders pdf.js viewer for ready paper", async ({ page, request }) => {
    const title = `Reader E2E ${Date.now()}`;
    const bytes = await fs.readFile(FIXTURE_PDF);

    const upload = await request.post("/api/v1/papers", {
      multipart: {
        file: {
          name: "reader-fixture.pdf",
          mimeType: "application/pdf",
          buffer: bytes,
        },
        title,
      },
    });
    expect(upload.status()).toBe(201);
    const { id } = (await upload.json()) as { id: string };

    const ingest = await request.post(`/api/v1/papers/${id}/ingest`);
    expect(ingest.ok()).toBe(true);

    const response = await page.goto(`/papers/${id}`);
    expect(response?.status()).toBe(200);

    const fileResponse = await request.get(`/api/v1/papers/${id}/file`);
    expect(fileResponse.status()).toBe(200);
    expect(fileResponse.headers()["content-type"]).toBe("application/pdf");

    const root = page.getByTestId("pdf-viewer-root");
    await expect(root).toBeVisible();
    await expect(page.locator("canvas").first()).toBeVisible({ timeout: 15_000 });
  });
});