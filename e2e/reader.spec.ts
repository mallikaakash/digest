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

    await expect(page.getByText("Key passages · extracted locally")).toBeVisible();
    await page.getByText("Ask about the evidence").click();
    await expect(page.getByTestId("chat-composer-input")).toHaveValue(/main claim/);
    await page.getByRole("button", { name: "Add to GitHub" }).click();
    const app = await page.getByRole("button", { name: "Connect GitHub" }).isVisible();
    if (app) {
      await page.route("**/api/v1/github", (route) => {
        const { action } = route.request().postDataJSON();
        return route.fulfill({
          json:
            action === "start"
              ? { handle: "pending", userCode: "TEST-CODE", interval: 1 }
              : { handle: "connected", repository: "reader/digest-papers" },
        });
      });
      await page.getByRole("button", { name: "Connect GitHub" }).click();
      await expect(page.getByText("TEST-CODE")).toBeVisible();
      await expect(page.getByText("Connected to", { exact: false })).toBeVisible();
    } else await expect(page.getByLabel("GitHub token")).toHaveAttribute("type", "password");
    let requests = 0;
    await page.route(`**/api/v1/papers/${id}/archive`, async (route) => {
      const data = route.request().postDataJSON();
      if (app) {
        expect(data.handle).toBe("connected");
        expect(data.token).toBeUndefined();
      }
      requests++;
      expect(data.confirmation).toBe(requests === 1 ? undefined : "checked");
      await route.fulfill({
        json: {
          repository: "reader/digest-papers",
          private: true,
          files: [{ name: "study.json", size: 60 }],
          confirmation: "checked",
          url: requests === 2 ? "https://github.com/reader/digest-papers" : undefined,
        },
      });
    });

    if (!app) await page.getByLabel("GitHub token").fill("test-only");
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(page.getByText("Private · reader/digest-papers")).toBeVisible();
    expect(requests).toBe(1);
    await page.getByRole("button", { name: "Save snapshot" }).click();
    await expect(page.getByText("Saved to GitHub")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: "Update GitHub" }).click();
    if (app) await page.getByRole("button", { name: "Disconnect" }).click();
    else await expect(page.getByLabel("GitHub token")).toHaveValue("");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    const fileResponse = await request.get(`/api/v1/papers/${id}/file`);
    expect(fileResponse.status()).toBe(200);
    expect(fileResponse.headers()["content-type"]).toBe("application/pdf");

    const root = page.getByTestId("pdf-viewer-root");
    await expect(root).toBeVisible();
    await expect(page.locator("canvas").first()).toBeVisible({ timeout: 15_000 });
  });

  test("send message shows assistant reply; citation chip click is safe", async ({
    page,
    request,
  }) => {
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
          content:
            "**The fixture mentions ingest** text for testing.\n\n|Method|Score|\n|---|---|\n|Baseline|3|\n\n$x^2$",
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

    await expect(assistant.locator("strong").first()).toContainText("fixture mentions ingest");
    await expect(assistant.locator("table")).toContainText("Baseline");
    await expect(assistant.locator(".katex")).toBeVisible();
    await expect(assistant.getByText("Digest ingest fixture text")).toBeHidden();
    await assistant.locator("summary").click();
    await expect(assistant.getByText("Digest ingest fixture text", { exact: false })).toBeVisible();
    await page.getByLabel("Answer source").selectOption("vision");
    await page.route(`**/api/v1/papers/${id}/chat`, async (route) => {
      expect(route.request().postDataJSON().visionPage).toBe(1);
      await route.fulfill({
        json: {
          content: "Reading from plot",
          citations: [
            {
              chunkId: "image-page",
              paperId: id,
              page: 1,
              section: "Original page image",
              quote: "Open the page",
            },
          ],
        },
      });
    });
    await page.getByTestId("chat-composer-input").fill("Read this chart");
    await page.getByTestId("chat-send").click();
    await expect(page.getByText("Reading from plot")).toBeVisible();
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await page.getByTestId("citation-chip").first().click();
    await expect(page.getByTestId("pdf-viewer-root")).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });
});
