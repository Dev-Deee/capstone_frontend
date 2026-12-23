import { test, expect } from "../support/fixtures";
import { API_URL, PASSWORD } from "../support/env";
import { linkFor, mark } from "../support/mailbox";
import { call, login, ok, throwawayStudent } from "../support/school";

// Signing in and out, verifying an email, resetting and changing a password,
// lockout, devices. Tests that change an account use a throwaway student.

const NEW_PASSWORD = `${PASSWORD}-New2`;

async function fillLogin(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator("#identifier").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("form button[type=submit]").click();
}

test("signing in through the form lands on the right dashboard for each role", async ({ browser, school }) => {
  test.setTimeout(120_000); // four sign-ins in a row
  const expected = { founder: /\/dashboard\/super-admin/, facilitator: /\/dashboard\/facilitator/,
    student: /\/dashboard\/student/, admin: /\/dashboard\/admin/ } as const;
  for (const [role, url] of Object.entries(expected)) {
    const page = await browser.newPage();
    await fillLogin(page, school.people[role as keyof typeof expected].email, PASSWORD);
    await expect(page, role).toHaveURL(url);
    await page.close();
  }
});

test("an unverified account can't sign in until the emailed link is opened", async ({ page, request, school }) => {
  const since = mark();
  const s = await throwawayStudent(request, school, { verify: false });
  await fillLogin(page, s.email, PASSWORD);
  await expect(page.getByText(/verify/i).first()).toBeVisible();
  await expect(page).toHaveURL(/\/login/);

  const link = await linkFor(s.email, "/verify-email", since);
  await page.goto(new URL(link).pathname + new URL(link).search);
  await expect(page.getByText("Email verified.")).toBeVisible();
  await page.waitForURL(/\/login/);
  await fillLogin(page, s.email, PASSWORD);
  await expect(page).toHaveURL(/\/dashboard\/student/);
});

test("a verification link that's been tampered with shows a clear failure", async ({ page }) => {
  await page.goto("/verify-email?token=not-a-real-token");
  await expect(page.getByText("Verification failed")).toBeVisible();
});

test("forgot password: the emailed link resets it once, and only the new password works", async ({ page, request, school }) => {
  const s = await throwawayStudent(request, school);
  const since = mark();
  await page.goto("/forgot-password");
  await page.getByPlaceholder("e.g. amara.okafor@example.com").fill(s.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("Check your email")).toBeVisible();

  const link = await linkFor(s.email, "/reset-password", since);
  await page.goto(new URL(link).pathname + new URL(link).search);
  await page.getByPlaceholder("New password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page.getByText("Password reset.")).toBeVisible();

  expect((await call(request, null, "POST", "/api/auth/login", { identifier: s.email, password: PASSWORD })).status,
    "old password").toBeGreaterThanOrEqual(400);
  await login(request, s.email, NEW_PASSWORD);

  // The same link can't be used again.
  const token = new URL(link).searchParams.get("token");
  const again = await call(request, null, "POST", "/api/auth/reset-password", { token, newPassword: `${NEW_PASSWORD}x` });
  expect(again.status, "reusing a reset link").toBeGreaterThanOrEqual(400);
});

test("asking to reset an unknown email doesn't reveal whether it exists", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByPlaceholder("e.g. amara.okafor@example.com").fill("nobody-at-all@cadence.test");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("Check your email")).toBeVisible();
});

test("five wrong passwords lock the account; even the right one is then refused", async ({ page, request, school }) => {
  const s = await throwawayStudent(request, school);
  for (let i = 0; i < 5; i++) {
    const r = await call(request, null, "POST", "/api/auth/login", { identifier: s.email, password: `Wrong-${i}-Pass!` });
    expect(r.status).toBeGreaterThanOrEqual(400);
  }
  await fillLogin(page, s.email, PASSWORD);
  await expect(page.getByText(/locked/i).first()).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("changing the password in account settings: old one stops working", async ({ browser, request, school }) => {
  const s = await throwawayStudent(request, school);
  const page = await browser.newPage();
  await fillLogin(page, s.email, PASSWORD);
  await page.waitForURL(/\/dashboard\/student/);
  await page.goto("/dashboard/student/profile");
  await page.getByRole("button", { name: "Password", exact: true }).click();
  const fields = page.locator('input[type="password"]');
  await fields.nth(0).fill(PASSWORD);
  await fields.nth(1).fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Update Password" }).click();
  await expect(page.getByText(/Password changed/)).toBeVisible();
  expect((await call(request, null, "POST", "/api/auth/login", { identifier: s.email, password: PASSWORD })).status)
    .toBeGreaterThanOrEqual(400);
  await login(request, s.email, NEW_PASSWORD);
  await page.close();
});

test("a wrong current password doesn't change anything", async ({ request, school }) => {
  const s = await throwawayStudent(request, school);
  const r = await call(request, s.accessToken, "POST", "/api/auth/change-password",
    { currentPassword: "Not-my-password-1!", newPassword: NEW_PASSWORD });
  expect(r.status).toBeGreaterThanOrEqual(400);
  await login(request, s.email, PASSWORD);
});

test("weak new passwords are refused", async ({ request, school }) => {
  const s = await throwawayStudent(request, school);
  for (const weak of ["short1!", "alllowercase1!", "NoDigitsHere!", "NoSymbols123", "a".repeat(200)]) {
    const r = await call(request, s.accessToken, "POST", "/api/auth/change-password",
      { currentPassword: PASSWORD, newPassword: weak });
    expect(r.status, `"${weak.slice(0, 20)}" accepted`).toBeGreaterThanOrEqual(400);
  }
});

test("signing out ends the session in the browser and on the server", async ({ browser, request, school }) => {
  const s = await throwawayStudent(request, school);
  const page = await browser.newPage();
  await fillLogin(page, s.email, PASSWORD);
  await page.waitForURL(/\/dashboard\/student/);
  const refresh = await page.evaluate(() => localStorage.getItem("cadence_refresh_token"));
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.waitForLoadState("load");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("cadence_access_token")).catch(() => "navigating"))
    .toBeNull();
  await page.goto("/dashboard/student");
  await expect(page).toHaveURL(/\/login/);
  const r = await call(request, null, "POST", "/api/auth/refresh", { refreshToken: refresh });
  expect(r.status, "refresh token after sign-out").toBeGreaterThanOrEqual(400);
  await page.close();
});

test("the devices tab lists the current sign-in", async ({ as }) => {
  const page = await as("student2", "/dashboard/student/profile");
  await page.getByRole("button", { name: "Devices", exact: true }).click();
  await expect(page.getByText("Active Devices")).toBeVisible();
  await expect(page.getByText("Active", { exact: true }).first()).toBeVisible();
});

// The local backend runs like production today: no SMS provider, phone verification off.
test("with phone verification off there is no Phone tab, and the API says it's unavailable", async ({ as, request, tokenFor }) => {
  const me = await ok<any>(request, await tokenFor("student2"), "GET", "/api/users/me");
  test.skip(me.phoneVerificationAvailable, "this backend has phone verification switched on");
  const page = await as("student2", "/dashboard/student/profile");
  await expect(page.getByRole("button", { name: "Devices", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Phone", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Send verification code" })).toHaveCount(0);
  const send = await call(request, await tokenFor("student2"), "POST", "/api/auth/send-phone-otp");
  expect(send.status).toBe(409);
});

test("forged, expired-looking and missing tokens are refused by the API", async ({ request, tokenFor }) => {
  const real = await tokenFor("student");
  const [h, p] = real.split(".");
  const forged = `${h}.${p}.AAAA${"x".repeat(40)}`;
  const claims = JSON.parse(Buffer.from(p, "base64url").toString());
  const elevated = Buffer.from(JSON.stringify({ ...claims, roles: ["SUPER_ADMIN"], role: "SUPER_ADMIN" })).toString("base64url");
  const noneAlg = `${Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url")}.${elevated}.`;
  for (const [label, token] of [["forged signature", forged], ["edited roles", `${h}.${elevated}.${real.split(".")[2]}`],
      ["alg none", noneAlg], ["garbage", "abc.def.ghi"]] as const) {
    const r = await request.get(`${API_URL}/api/users/me`, { headers: { Authorization: `Bearer ${token}` } });
    expect([401, 403], label).toContain(r.status());
  }
  const none = await request.get(`${API_URL}/api/users/me`);
  expect([401, 403]).toContain(none.status());
  // The real one still works.
  await ok(request, real, "GET", "/api/users/me");
});
