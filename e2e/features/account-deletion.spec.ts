import { test, expect } from "../support/fixtures";
import { PASSWORD } from "../support/env";
import { call, login, throwawayStudent } from "../support/school";

// Deleting your own account (backend A6): password again, every session ends,
// and the old email no longer signs in.

test("deleting your account needs your password, signs out everywhere and can't be signed back into", async ({ as, page, request, school }) => {
  const student = await throwawayStudent(request, school);
  const other = await login(request, student.email); // a second device

  const settings = await as({ email: student.email }, "/dashboard/student/profile");
  await settings.getByRole("button", { name: "Privacy" }).click();
  await expect(settings.getByRole("heading", { name: "Delete account" })).toBeVisible();
  await expect(settings.getByText(/stay in your school's records, under "Deleted User"/)).toBeVisible();
  await settings.getByRole("button", { name: "Delete my account" }).click();

  // The wrong password changes nothing.
  const password = settings.getByLabel("Enter your password to delete your account");
  await password.fill(`${PASSWORD}-wrong`);
  await settings.getByRole("button", { name: "Delete my account" }).click();
  const section = settings.getByRole("region", { name: "Delete account" });
  await expect(section.getByRole("alert")).toHaveText("That password isn't right");
  expect((await call(request, other.accessToken, "GET", "/api/users/me")).status).toBe(200);

  await password.fill(PASSWORD);
  await settings.getByRole("button", { name: "Delete my account" }).click();
  await settings.waitForURL(/\/login\?deleted=1/);
  await expect(settings.getByRole("status")).toHaveText("Your account has been deleted.");

  // Every session has ended.
  expect((await call(request, other.accessToken, "GET", "/api/users/me")).status).toBeGreaterThanOrEqual(401);
  expect((await call(request, null, "POST", "/api/auth/refresh", { refreshToken: other.refreshToken })).status)
    .toBeGreaterThanOrEqual(400);

  // The old email no longer signs in.
  await page.goto("/login");
  await page.locator("#identifier").fill(student.email);
  await page.locator("#password").fill(PASSWORD);
  await page.locator("form button[type=submit]").click();
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("someone who withdrew consent can delete their account from the consent screen", async ({ page, request, school }) => {
  const student = await throwawayStudent(request, school);
  const session = await login(request, student.email);
  expect((await call(request, session.accessToken, "POST", "/api/consent/withdraw", { type: "GENERAL" })).status).toBe(200);

  await page.goto("/login");
  await page.locator("#identifier").fill(student.email);
  await page.locator("#password").fill(PASSWORD);
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(/\/consent/);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByLabel("Enter your password to delete your account").fill(PASSWORD);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.waitForURL(/\/login\?deleted=1/);
  await expect(page.getByRole("status")).toHaveText("Your account has been deleted.");
});
