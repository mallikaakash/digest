import { test, expect } from "@playwright/test";
test("choose a chat endpoint without changing offline search", async ({ page }) => {
  await page.route("**/api/v1/settings", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.chatBaseUrl).toBe("https://openrouter.ai/api/v1");
    expect(body.embeddingProvider).toBe("local");
    expect(body.chatApiKey).toBe("test-only");
    await route.fulfill({
      json: {
        ...body,
        chatApiKey: undefined,
        configured: true,
        apiKeySource: "local",
        apiKeyConfigured: true,
        embeddingBaseUrl: "",
      },
    });
  });
  await page.route("**/api/v1/settings/test", (r) =>
    r.fulfill({ json: { ok: true, detail: "Model responded" } }),
  );
  await page.goto("/settings");
  await page.getByRole("combobox", {name:"Provider"}).selectOption({ label: "OpenRouter" });
  await page.getByLabel("Chat API key").fill("test-only");
  await page.getByText("Save and test", { exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Model responded");
  await expect(page.getByLabel("Chat API key")).toHaveValue("");
});
