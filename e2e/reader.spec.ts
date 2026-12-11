import { expect, test } from "@playwright/test";
import path from "node:path";
import fs from "node:fs/promises";

import { mutationHeaders } from "./helpers";

const FIXTURE_PDF = path.join(process.cwd(), "test/fixtures/minimal-text.pdf");

test.describe("paper reader", () => {
  test("renders pdf.js viewer for ready paper", async ({ page, request }) => {
    const title = `Reader E2E ${Date.now()}`;
    const bytes = await fs.readFile(FIXTURE_PDF);

    const upload = await request.post("/api/v1/papers", {
      headers: mutationHeaders(),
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

    const ingest = await request.post(`/api/v1/papers/${id}/ingest`, {
      headers: mutationHeaders(),
    });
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

  test("send message shows assistant reply; citation chip click is safe", async ({ page, request }) => {
    const title = `Reader chat E2E ${Date.now()}`;
    const bytes = await fs.readFile(FIXTURE_PDF);

    const upload = await request.post("/api/v1/papers", {
      headers: mutationHeaders(),
      multipart: {
        file: {
          name: "reader-chat-fixture.pdf",
          mimeType: "application/pdf",
          buffer: bytes,
        },
        title,
      },
    });
    expect(upload.status()).toBe(201);
    const { id } = (await upload.json()) as { id: string };

    const ingest = await request.post(`/api/v1/papers/${id}/ingest`, {
      headers: mutationHeaders(),
    });
    expect(ingest.ok()).toBe(true);

    await page.route(`**/api/v1/papers/${id}/chat`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          content: "The fixture mentions ingest text for testing.",
          citations: [
            {
              paperId: id,
              chunkId: "00000000-0000-4000-8000-000000000001",
              quote: "Digest ingest fixture text",
              page: 1,
              section: null,
            },
          ],
        }),
      });
    });

    await page.goto(`/papers/${id}`);
    await expect(page.getByTestId("paper-chat-panel")).toBeVisible();

    await page.getByTestId("chat-composer-input").fill("What is in this paper?");
    await page.getByTestId("chat-send").click();

    const assistant = page.getByTestId("chat-message-assistant");
    await expect(assistant).toBeVisible();
    await expect(assistant).toContainText("fixture mentions ingest");

    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.getByTestId("citation-chip").first().click();
    await expect(page.getByTestId("pdf-viewer-root")).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });
});