import { expect, test } from "@playwright/test";
const password = "kui-dev-seed";

test.describe("sign in", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("INV-S3 archived accounts see the same generic error as wrong credentials", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByLabel("Username").fill("joko.santoso");
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("main")).toContainText(/Username or password is incorrect/i, {
      timeout: 15_000,
    });
  });

  test("INV-S4 unknown usernames see the same generic error as a wrong password", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByLabel("Username").fill("nobody.here");
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("main")).toContainText(/Username or password is incorrect/i, {
      timeout: 15_000,
    });
    await page.getByLabel("Username").fill("reza");
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("main")).toContainText(/Username or password is incorrect/i, {
      timeout: 15_000,
    });
  });

  test("INV-S5 five failures lock the username even with the right password", async ({ page }, testInfo) => {
    const user = `lockout.${testInfo.project.name}`;
    await page.goto("/sign-in");
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await page.getByLabel("Username").fill(user);
      await page.getByLabel("Password").fill(`wrong-password-${String(attempt)}`);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page.getByRole("main")).toContainText(/Username or password is incorrect/i, {
        timeout: 15_000,
      });
    }
    await page.reload();
    await expect(page.getByRole("main")).toContainText("Too many sign-in attempts", { timeout: 15_000 });
    await expect(page.getByRole("main")).toContainText(/Try again after \d{2}:\d{2}/);
    await expect(page.getByRole("button", { name: "Sign in" })).toBeDisabled();
  });
});

test.describe("volunteer sign in", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("a seed volunteer signs in and lands on the volunteer homepage route", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByLabel("Username").fill("ayu.lestari");
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/volunteer", { timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Sign in" })).toHaveCount(0);
  });

  test("a signed-in volunteer is kept off admin-only routes", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByLabel("Username").fill("ayu.lestari");
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/volunteer", { timeout: 15_000 });
    await page.goto("/volunteers");
    await expect(page).toHaveURL("/volunteer");
    await expect(page.getByRole("heading", { name: "Sign in" })).toHaveCount(0);
  });

  test("a signed-in volunteer visiting the admin homepage is sent to /volunteer", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByLabel("Username").fill("ayu.lestari");
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL("/volunteer", { timeout: 15_000 });
    await page.goto("/");
    await expect(page).toHaveURL("/volunteer");
    await expect(page.getByRole("heading", { name: "Sign in" })).toHaveCount(0);
  });
});

test("account menu signs out back to sign in", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});
