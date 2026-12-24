import { test, expect } from "../support/fixtures";
import { PASSWORD, RUN } from "../support/env";
import { call, inviteAndAccept, login } from "../support/school";

// Admins and super admins get the same Account Settings page as everyone
// else (it was missing for them), with account deletion under Privacy
// (backend A6, #45). The only super admin of an institution can't delete
// their account until someone else is one too.

test("an admin opens Account Settings from the menu and deletes their own account", async ({ as, request, school, tokenFor }) => {
  const who = { first: "Nneka", last: `Admin${RUN}`, email: `staff-del-${RUN}@cadence.test` };
  await inviteAndAccept(request, await tokenFor("founder"), who, {
    targetRole: "ADMIN", adminRolePublicId: school.adminRole, cohortPublicId: school.cohort,
  });

  const page = await as({ email: who.email }, "/dashboard/admin");
  await page.getByRole("link", { name: "Account Settings" }).first().click();
  await page.waitForURL(/\/dashboard\/admin\/account$/);
  await page.getByRole("button", { name: "Privacy" }).click();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByLabel("Enter your password to delete your account").fill(PASSWORD);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.waitForURL(/\/login\?deleted=1/);
  await expect(page.getByRole("status")).toHaveText("Your account has been deleted.");

  const again = await call(request, null, "POST", "/api/auth/login", { email: who.email, password: PASSWORD });
  expect(again.status).toBeGreaterThanOrEqual(400);
});

test("the only super admin is told what to do first, and keeps their account", async ({ as, request, school }) => {
  const page = await as("founder", "/dashboard/super-admin");
  await page.getByRole("link", { name: "Account Settings" }).first().click();
  await page.waitForURL(/\/dashboard\/super-admin\/account$/);
  await page.getByRole("button", { name: "Privacy" }).click();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByLabel("Enter your password to delete your account").fill(PASSWORD);
  await page.getByRole("button", { name: "Delete my account" }).click();

  const section = page.getByRole("region", { name: "Delete account" });
  await expect(section.getByRole("alert")).toHaveText(
    "You're the only super admin of an institution. Make someone else a super admin there before deleting your account.");
  await expect(page).toHaveURL(/\/dashboard\/super-admin\/account$/);
  expect((await login(request, school.people.founder.email)).accessToken).toBeTruthy();
});
