import { test, expect } from "../support/fixtures";
import { PASSWORD, RUN, phone } from "../support/env";
import { linkFor, mark } from "../support/mailbox";
import { call, login, ok, throwawayStudent } from "../support/school";

// People and permissions: the users list, suspend/restore, editing, moving and
// removing people, admin roles, cohort-scoped admins, student invite codes and
// facilitator assignments.

test("the users list shows everyone, filters by role and searches by name", async ({ as, school }) => {
  const page = await as("founder", "/dashboard/super-admin/users");
  for (const p of Object.values(school.people)) {
    await expect(page.getByText(`${p.first} ${p.last}`).first(), p.email).toBeVisible();
  }
  await page.getByRole("tab", { name: /Facilitators/ }).click();
  await expect(page.getByText(`${school.people.facilitator.first} ${school.people.facilitator.last}`)).toBeVisible();
  await expect(page.getByText(`${school.people.student.first} ${school.people.student.last}`)).toHaveCount(0);
  await page.getByRole("tab", { name: /^All/ }).click();
  await page.getByRole("searchbox").fill(school.people.student2.last);
  await expect(page.getByText(`${school.people.student2.first} ${school.people.student2.last}`)).toBeVisible();
  await expect(page.getByText(`${school.people.student.first} ${school.people.student.last}`)).toHaveCount(0);
});

test("suspending someone locks them out; restoring lets them back in", async ({ as, request, school }) => {
  const s = await throwawayStudent(request, school);
  const page = await as("founder", "/dashboard/super-admin/users");
  const name = `${s.first} ${s.last}`;
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Suspend" }).click();
  await expect(page.getByText(/suspended|deactivated/i).first()).toBeVisible();

  const refused = await call(request, null, "POST", "/api/auth/login", { identifier: s.email, password: PASSWORD });
  expect(refused.status, "suspended person signing in").toBeGreaterThanOrEqual(400);
  // A session they already had stops working too.
  expect((await call(request, s.accessToken, "GET", "/api/submissions/mine")).status,
    "suspended person's existing session").toBeGreaterThanOrEqual(400);

  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Restore access" }).click();
  await expect.poll(async () => (await call(request, null, "POST", "/api/auth/login",
    { identifier: s.email, password: PASSWORD })).status).toBe(200);
});

test("editing someone's details saves them", async ({ as, request, school }) => {
  const s = await throwawayStudent(request, school);
  const page = await as("founder", "/dashboard/super-admin/users");
  await page.getByRole("button", { name: `Actions for ${s.first} ${s.last}` }).click();
  await page.getByRole("menuitem", { name: "Edit details" }).click();
  const first = page.locator('input[value="Temi"]').first();
  await first.fill("Temitope");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(`Temitope ${s.last}`).first()).toBeVisible();
});

test("moving a student to another cohort", async ({ as, request, school, tokenFor }) => {
  const s = await throwawayStudent(request, school);
  const page = await as("founder", "/dashboard/super-admin/users");
  await page.getByRole("button", { name: `Actions for ${s.first} ${s.last}` }).click();
  await page.getByRole("menuitem", { name: /Change cohort|Add to cohort/ }).click();
  await page.locator("select").filter({ hasText: "Select a cohort…" }).selectOption({ label: school.cohort2Name });
  await page.getByRole("button", { name: /Move student|Add to cohort/ }).last().click();
  await expect(page.getByText(school.cohort2Name).first()).toBeVisible();
  const user = await ok(request, await tokenFor("founder"), "GET", `/api/users/${s.publicId}`);
  expect(JSON.stringify(user)).toContain(school.cohort2Name);
});

test("removing someone from the institution", async ({ as, request, school }) => {
  const s = await throwawayStudent(request, school);
  const page = await as("founder", "/dashboard/super-admin/users");
  const name = `${s.first} ${s.last}`;
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Remove from institution" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText(/was removed from this institution/)).toBeVisible();
  await expect(page.getByRole("button", { name: `Actions for ${name}` })).toHaveCount(0);
  // Their old session can no longer act in this institution.
  expect((await call(request, s.accessToken, "GET", "/api/submissions/mine")).status).toBeGreaterThanOrEqual(400);
});

test("the founder can't suspend or demote themselves", async ({ request, school, tokenFor }) => {
  const t = await tokenFor("founder");
  const me = school.people.founder.publicId;
  expect((await call(request, t, "PATCH", `/api/users/${me}/deactivate`)).status).toBeGreaterThanOrEqual(400);
  expect((await call(request, t, "PUT", `/api/users/${me}/roles`, { roles: ["STUDENT"] })).status).toBeGreaterThanOrEqual(400);
  await login(request, school.people.founder.email);
});

test("creating an admin role with chosen permissions", async ({ as, request, tokenFor }) => {
  const page = await as("founder", "/dashboard/super-admin/users?tab=roles");
  const roleName = `Attendance desk ${RUN}`;
  await page.getByRole("button", { name: "New role" }).click();
  await page.getByPlaceholder("Role name (e.g. Community Manager)").fill(roleName);
  await page.getByLabel("Manage Resumption Codes").check();
  await page.getByLabel("View Institution Analytics").check();
  await page.getByRole("button", { name: "Create Role" }).click();
  await expect(page.getByText(roleName).first()).toBeVisible();
  const roles = await ok<any[]>(request, await tokenFor("founder"), "GET", "/api/admin-roles");
  const created = roles.find((r) => r.name === roleName);
  expect(created.permissions.sort()).toEqual(["MANAGE_RESUMPTION_CODES", "VIEW_INSTITUTION_ANALYTICS"]);
});

test("a cohort-scoped admin manages their cohort and nothing else", async ({ as, request, school, tokenFor }) => {
  const t = await tokenFor("admin");
  // Their own cohort: allowed.
  await ok(request, t, "POST", "/api/cohorts/invite-codes", { cohortPublicId: school.cohort });
  // Another cohort: refused.
  const other = await call(request, t, "POST", "/api/cohorts/invite-codes", { cohortPublicId: school.cohort2 });
  expect(other.status, "admin creating a code for a cohort outside their scope").toBeGreaterThanOrEqual(400);
  // Owner-only actions: refused.
  expect((await call(request, t, "POST", "/api/admin-roles", { name: "Escalate", permissions: ["MANAGE_USERS"] })).status)
    .toBeGreaterThanOrEqual(400);
  expect((await call(request, t, "PUT", `/api/users/${school.people.admin.publicId}/roles`, { roles: ["SUPER_ADMIN"] })).status,
    "admin making themselves super admin").toBeGreaterThanOrEqual(400);
  expect((await call(request, t, "POST", "/api/auth/staff-invites", {
    email: `escalate-${RUN}@cadence.test`, firstName: "E", lastName: "S", phoneNumber: phone(), targetRole: "SUPER_ADMIN",
  })).status, "admin inviting a co-owner").toBeGreaterThanOrEqual(400);

  const page = await as("admin", "/dashboard/admin");
  await expect(page).toHaveURL(/\/dashboard\/admin/);
  await expect(page.locator("h1").first()).toBeVisible();
});

test("student invite codes: generate in the UI; a one-use code works once", async ({ as, request, school }) => {
  const page = await as("founder", "/dashboard/super-admin/invites?tab=students");
  await page.locator("select").filter({ hasText: "Select a cohort…" }).selectOption({ label: school.cohort2Name });
  await page.getByPlaceholder("Unlimited").fill("1");
  await page.getByRole("button", { name: "Generate Code" }).click();
  const codeCell = page.getByText(/^[A-Z0-9]{6,10}$/).first();
  await expect(codeCell).toBeVisible();
  const code = (await codeCell.textContent())!.trim();

  const reg = (email: string) => call(request, null, "POST", "/api/auth/register", {
    inviteCode: code, firstName: "One", lastName: "Use", email, phoneNumber: phone(), password: PASSWORD, consentGiven: true,
  });
  expect((await reg(`oneuse-a-${RUN}@cadence.test`)).status).toBeLessThan(300);
  const second = await reg(`oneuse-b-${RUN}@cadence.test`);
  expect(second.status, "second use of a one-use code").toBeGreaterThanOrEqual(400);
});

test("a made-up invite code is refused on the register page", async ({ page }) => {
  await page.goto("/register?code=NOTACODE");
  await page.getByPlaceholder("Amara", { exact: true }).fill("No");
  await page.getByPlaceholder("Okafor", { exact: true }).fill("Code");
  await page.getByPlaceholder(/amara.okafor@example.com/).fill(`nocode-${RUN}@cadence.test`);
  await page.getByPlaceholder(/08012345678/).fill(phone());
  await page.locator('input[type="password"]').first().fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.locator("form button[type=submit]").click();
  await expect(page).toHaveURL(/\/register/);
  await expect(page.getByText(/invalid|not found|expired|code/i).first()).toBeVisible();
});

test("the same email can't register twice", async ({ request, school }) => {
  const r = await call(request, null, "POST", "/api/auth/register", {
    inviteCode: school.inviteCode, firstName: "Dup", lastName: "Licate", email: school.people.student.email,
    phoneNumber: phone(), password: PASSWORD, consentGiven: true,
  });
  expect(r.status).toBeGreaterThanOrEqual(400);
  expect(r.status, "duplicate email should be a clear 4xx, not a server error").toBeLessThan(500);
});

test("assigning a facilitator to a cohort and subject in the UI", async ({ as, request, school, tokenFor }) => {
  const page = await as("founder", "/dashboard/super-admin/cohorts?tab=facilitators");
  const f2 = school.people.facilitator2;
  const pick = page.locator("select").filter({ hasText: "Select a facilitator…" });
  await pick.selectOption((await pick.locator("option", { hasText: f2.first }).getAttribute("value"))!);
  await page.locator("select").filter({ hasText: "Select a cohort…" }).selectOption({ label: school.cohortName });
  await page.locator("select").filter({ hasText: "Select a subject…" }).selectOption({ label: school.subjectName });
  await page.getByRole("button", { name: /assign/i }).first().click();
  await expect(page.getByText("Facilitator assigned.")).toBeVisible();
  const mine = await ok<any[]>(request, await tokenFor("facilitator2"), "GET", "/api/facilitator-cohorts/me");
  expect(mine.map((m) => m.cohortPublicId)).toContain(school.cohort);
});

test("a staff invite link works once and can't be reused", async ({ page, request, school, tokenFor }) => {
  const email = `once-${RUN}@cadence.test`;
  const since = mark();
  await ok(request, await tokenFor("founder"), "POST", "/api/auth/staff-invites", {
    firstName: "Once", lastName: "Only", email, phoneNumber: phone(), targetRole: "FACILITATOR",
  });
  const link = await linkFor(email, "/accept-invite", since);
  const token = new URL(link).searchParams.get("token")!;
  await ok(request, null, "POST", "/api/auth/accept-invite", { token, password: PASSWORD, consentGiven: true });
  await page.goto(new URL(link).pathname + new URL(link).search);
  await expect(page.getByText(/can.t be used|already|expired|invalid/i).first()).toBeVisible();
  expect((await call(request, null, "POST", "/api/auth/accept-invite", { token, password: PASSWORD, consentGiven: true })).status)
    .toBeGreaterThanOrEqual(400);
});
