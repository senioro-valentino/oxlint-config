// The sonarjs layer: a rule for Playwright tests.
import { expect, test } from "@playwright/test";

test("shows the saved item", async ({ page }) => {
  await page.goto("/items");
  await page.waitForTimeout(1000);
  await expect(page.getByText("Saved")).toBeVisible();
});
