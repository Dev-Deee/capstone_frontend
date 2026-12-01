import { test, expect } from "@playwright/test";
import { expectNoCrashScreen, watchForCrashes } from "./support/app";

// Public pages render without crashing, on desktop and phone sizes, and the
// signed-in area turns away people who aren't signed in.

const publicPages = ["/", "/login", "/signup", "/register", "/forgot-password", "/accept-invite?token=not-a-real-token"];

for (const path of publicPages) {
  test(`public page ${path} loads cleanly`, async ({ page }) => {
    const errors = watchForCrashes(page);
    const res = await page.goto(path);
    expect(res?.status(), "HTTP status").toBeLessThan(400);
    await expect(page.locator("body")).not.toBeEmpty();
    await expectNoCrashScreen(page);
    // Nothing wider than the screen (no sideways scrolling on phones).
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, "horizontal overflow in px").toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}

test("signed-out visitors are sent to sign in", async ({ page }) => {
  for (const path of ["/dashboard", "/dashboard/super-admin", "/dashboard/student", "/dashboard/messages", "/dashboard/platform"]) {
    await page.goto(path);
    await expect(page, `${path} while signed out`).toHaveURL(/\/login/);
  }
});

test("a wrong password is refused with a message, not a crash", async ({ page }) => {
  const errors = watchForCrashes(page);
  await page.goto("/login");
  await page.locator("#identifier").fill("nobody@cadence.test");
  await page.locator("#password").fill("Wrong-password-1!");
  await page.locator("form button[type=submit]").click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText(/invalid|incorrect|wrong|not found|failed/i).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("an unknown page shows a not-found page", async ({ page }) => {
  const res = await page.goto("/this-page-does-not-exist");
  expect(res?.status()).toBe(404);
});

test("the app can be installed: manifest and service worker are served", async ({ page, request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBeTruthy();
  const m = await manifest.json();
  expect(m.name).toMatch(/Cadence/);
  expect(m.icons?.length).toBeGreaterThan(0);
  const sw = await request.get("/sw.js");
  expect(sw.ok()).toBeTruthy();
  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
});
