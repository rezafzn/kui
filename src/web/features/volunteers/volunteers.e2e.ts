import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const failingImpacts = new Set(["serious", "critical"]);

test.beforeEach(async ({ page }) => {
  await page.goto("/volunteers");
  await expect(page.getByRole("heading", { level: 1, name: "Volunteers" })).toBeVisible();
  await expect(page.getByRole("table", { name: "Volunteers" })).toBeVisible();
});

test("the volunteers table lists active volunteers with their division and role", async ({ page }) => {
  const table = page.getByRole("table", { name: "Volunteers" });
  const ayu = table.getByRole("row").filter({ hasText: "Ayu Lestari" });
  await expect(ayu).toContainText("Media & Design");
  await expect(ayu).toContainText("Division head");
});

test("the division filter narrows the table to one division", async ({ page }) => {
  const divisions = page.getByRole("radiogroup", { name: "Division" });
  await expect(divisions.getByRole("radio", { name: /Administration/ })).toBeEnabled();
  await divisions.getByText("Administration").click();
  const table = page.getByRole("table", { name: "Volunteers" });
  await expect(table.getByRole("row").filter({ hasText: "Bima Saputra" })).toBeVisible();
  await expect(table.getByRole("row").filter({ hasText: "Ayu Lestari" })).toHaveCount(0);
});

test("the role menu filters the table", async ({ page }) => {
  await page.getByRole("button", { name: "All roles" }).click();
  await page.getByRole("menuitemradio", { name: "Member" }).click();
  const table = page.getByRole("table", { name: "Volunteers" });
  await expect(table.getByRole("row").filter({ hasText: "Division head" })).toHaveCount(0);
});

test("a search that matches nobody shows no results and Clear filters restores the table", async ({
  page,
}) => {
  await page.getByRole("searchbox", { name: "Search volunteers by name or email" }).fill("nobody at all");
  await expect(page.getByText("No volunteers match these filters")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByRole("table", { name: "Volunteers" })).toBeVisible();
});

test("INV-D3 the volunteers page has no serious or critical axe violations", async ({ page }) => {
  await expect(page.getByRole("table", { name: "Volunteers" })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations
    .filter((violation) => failingImpacts.has(violation.impact ?? ""))
    .map((violation) => violation.id);
  expect(serious).toEqual([]);
});
