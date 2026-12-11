import { expect, test } from "@playwright/test";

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

test.describe("marketing landing", () => {
  test("returns 200, primary CTA to library, no payment copy, no console errors", async ({
    page,
  }) => {
    const errors = collectConsoleErrors(page);
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);

    const primaryCta = page.getByTestId("landing-primary-cta");
    await expect(primaryCta).toBeVisible();
    await expect(primaryCta).toHaveAttribute("href", "/library");

    const marketingText = await page.locator("main").innerText();
    expect(marketingText.toLowerCase()).not.toContain("stripe");
    expect(marketingText).not.toMatch(/\$\d/);
    expect(marketingText.toLowerCase()).not.toContain("pricing");

    expect(errors).toEqual([]);
  });
});