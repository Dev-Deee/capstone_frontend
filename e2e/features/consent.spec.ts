import { test, expect } from "../support/fixtures";
import { PASSWORD, phone } from "../support/env";
import { linkFor, mark } from "../support/mailbox";
import { call, login, ok, throwawayStudent } from "../support/school";

// Consent to the privacy notice (backend #30): required when accepting a staff
// invite as a new account; withdrawable, which signs out and asks again.

test("accepting a staff invite as a new account needs consent", async ({ page, request, school, tokenFor }) => {
  const email = `consent-invite-${school.run}-${Date.now().toString(36)}@cadence.test`;
  const since = mark();
  await ok(request, await tokenFor("founder"), "POST", "/api/auth/staff-invites", {
    firstName: "Cora", lastName: "Consent", email, phoneNumber: phone(), targetRole: "FACILITATOR",
  });
  const link = await linkFor(email, "/accept-invite", since);
  const token = new URL(link).searchParams.get("token")!;

  // The API refuses an acceptance without consent, and the invite still works afterwards.
  const refused = await call(request, null, "POST", "/api/auth/accept-invite", { token, password: PASSWORD, consentGiven: false });
  expect(refused.status).toBe(400);

  await page.goto(new URL(link).pathname + new URL(link).search);
  await page.locator("#pw").fill(PASSWORD);
  const consent = page.getByRole("checkbox", { name: /I consent to Cadence/ });
  await expect(consent).not.toBeChecked();
  // Without the box ticked, the form isn't sent.
  await page.getByRole("button", { name: /create account and join/i }).click();
  await expect(page).toHaveURL(/\/accept-invite/);
  await consent.check();
  await page.getByRole("button", { name: /create account and join/i }).click();
  await page.waitForURL(/\/dashboard\/facilitator/);
});

test("withdrawing consent signs out everywhere and asks again at the next sign-in", async ({ as, page, request, school }) => {
  const student = await throwawayStudent(request, school);
  // A second device, signed in before the withdrawal.
  const other = await login(request, student.email);
  const settings = await as({ email: student.email }, "/dashboard/student/profile");
  await settings.getByRole("button", { name: "Privacy" }).click();
  await settings.getByRole("button", { name: "Withdraw consent" }).click();
  await settings.getByRole("button", { name: "Yes, withdraw" }).click();
  await settings.waitForURL(/\/login/);

  // The other device can't refresh its session, and until its access token
  // expires the consent gate refuses it.
  expect((await call(request, null, "POST", "/api/auth/refresh", { refreshToken: other.refreshToken })).status)
    .toBeGreaterThanOrEqual(400);
  const otherDevice = await call(request, other.accessToken, "GET", "/api/notifications");
  expect(otherDevice.status).toBe(403);
  expect(otherDevice.body?.code).toBe("CONSENT_REQUIRED");

  // Signing in again goes to the consent screen first, and the API is limited until they agree.
  await page.goto("/login");
  await page.locator("#identifier").fill(student.email);
  await page.locator("#password").fill(PASSWORD);
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(/\/consent/);
  await expect(page.getByRole("heading", { name: "Review the privacy notice" })).toBeVisible();
  await expect(page.getByText(/You withdrew your consent/)).toBeVisible();
  const token = await page.evaluate(() => localStorage.getItem("cadence_access_token"));
  const limited = await call(request, token, "GET", "/api/notifications");
  expect(limited.status).toBe(403);
  expect(limited.body?.code).toBe("CONSENT_REQUIRED");

  await page.getByRole("checkbox", { name: /I consent to Cadence/ }).check();
  await page.getByRole("button", { name: "Agree and continue" }).click();
  await page.waitForURL(/\/dashboard\/student/);
  expect((await call(request, token, "GET", "/api/notifications")).status).toBe(200);
});
