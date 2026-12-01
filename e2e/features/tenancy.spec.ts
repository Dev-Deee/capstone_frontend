import { test, expect } from "../support/fixtures";
import type { APIRequestContext, Browser, Page } from "@playwright/test";
import { PASSWORD, RUN, phone, platformAdmin } from "../support/env";
import { linkFor, mark } from "../support/mailbox";
import { call, login, ok, throwawayStudent, verifyEmail } from "../support/school";

// Several institutions on one Cadence: nothing crosses between them, people
// can belong to more than one, and the platform admin can suspend one.

let seq = 0;
async function otherSchool(request: APIRequestContext) {
  seq += 1;
  const email = `other-founder-${RUN}-${seq}-${Date.now().toString(36)}@cadence.test`;
  const name = `Other School ${RUN} ${seq}-${Date.now().toString(36)}`;
  const since = mark();
  const auth = await ok(request, null, "POST", "/api/institutions/signup", {
    institutionName: name, handle: `other-${RUN}-${seq}-${Date.now().toString(36)}`, firstName: "Olu", lastName: "Other",
    email, phoneNumber: phone(), password: PASSWORD, consentGiven: true,
  });
  await verifyEmail(request, email, since);
  return { name, email, token: auth.accessToken as string, institutionPublicId: auth.institutionPublicId as string };
}

async function signedIn(browser: Browser, email: string, password: string, path: string): Promise<Page> {
  const page = await browser.newPage();
  await page.goto("/login");
  await page.locator("#identifier").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(/\/dashboard/);
  if (path) await page.goto(path);
  return page;
}

test("another school's founder can't read or change anything in this school", async ({ request, school }) => {
  const b = await otherSchool(request);
  const A = school;
  const attempts: [string, string, unknown?][] = [
    ["GET", `/api/cohorts/${A.cohort}`],
    ["GET", `/api/users/${A.people.student.publicId}`],
    ["PATCH", `/api/users/${A.people.student.publicId}/deactivate`],
    ["PATCH", `/api/users/${A.people.student.publicId}`, { firstName: "Hacked", lastName: "Name" }],
    ["PUT", `/api/users/${A.people.student.publicId}/roles`, { roles: ["SUPER_ADMIN"] }],
    ["POST", "/api/cohorts/invite-codes", { cohortPublicId: A.cohort }],
    ["POST", `/api/cohorts/${A.cohort}/enrollments`, { studentPublicId: A.people.student.publicId }],
    ["GET", `/api/assignments/cohort/${A.cohort}`],
    ["POST", "/api/facilitator-cohorts", { facilitatorPublicId: A.people.facilitator.publicId, cohortPublicId: A.cohort, subjectPublicId: A.subject }],
    ["POST", "/api/conversations", { userPublicId: A.people.student.publicId }],
    ["POST", "/api/announcements", { title: "Hi", body: "From outside", cohortPublicIds: [A.cohort] }],
    ["GET", `/api/institutions/${A.institutionPublicId}`],
    ["POST", "/api/admin-roles/assign", { userPublicId: A.people.student.publicId, adminRolePublicId: A.adminRole }],
    ["GET", `/api/admin/analytics/students/${A.people.student.publicId}`],
  ];
  const leaks: string[] = [];
  for (const [method, path, body] of attempts) {
    const r = await call(request, b.token, method, path, body);
    if (r.status < 400 || r.status >= 500) leaks.push(`${method} ${path} → ${r.status} ${JSON.stringify(r.body)?.slice(0, 120)}`);
  }
  expect(leaks, "requests from another school that weren't cleanly refused").toEqual([]);

  // Lists only show their own school.
  const users = await ok<any[]>(request, b.token, "GET", "/api/users");
  const emails = users.map((u) => u.email);
  for (const p of Object.values(A.people)) expect(emails).not.toContain(p.email);
  const cohorts = await ok<any[]>(request, b.token, "GET", "/api/cohorts");
  expect(cohorts.map((c) => c.publicId)).not.toContain(A.cohort);
});

test("an existing account invited to a second school joins it and switches between both", async ({ as, request, school }) => {
  const b = await otherSchool(request);
  const fac = school.people.facilitator;
  const since = mark();
  await ok(request, b.token, "POST", "/api/auth/staff-invites", { email: fac.email, targetRole: "FACILITATOR" });
  const link = await linkFor(fac.email, "/accept-invite", since);

  const page = await as("facilitator", new URL(link).pathname + new URL(link).search);
  await page.getByRole("button", { name: `Accept and open ${b.name}` }).click();
  await page.waitForURL(/\/dashboard\/facilitator/);
  await expect(page.getByRole("button", { name: new RegExp(b.name.slice(0, 18)) }).first()).toBeVisible();

  // Switch back to the first school from the institution menu.
  await page.getByRole("button", { name: new RegExp(b.name.slice(0, 18)) }).first().click();
  await page.getByRole("menuitem", { name: new RegExp(school.name) }).click();
  await expect(page.getByRole("button", { name: new RegExp(school.name.slice(0, 18)) }).first()).toBeVisible();
  const mine = await ok<any[]>(request, (await login(request, fac.email)).accessToken, "GET", "/api/institutions/mine");
  expect(mine.map((m) => m.institutionName).sort()).toEqual([b.name, school.name].sort());
});

test("a signed-in person can start another institution and lands in it", async ({ as }) => {
  const page = await as("founder", "/dashboard/new-institution");
  const name = `Side Project ${RUN} ${Date.now().toString(36)}`;
  await page.locator("#n").fill(name);
  await expect(page.getByText(/Available/)).toBeVisible();
  await page.getByRole("button", { name: "Create and switch to it" }).click();
  await page.waitForURL(/\/dashboard\/super-admin/);
  await expect(page.getByRole("button", { name: new RegExp(name.slice(0, 18)) }).first()).toBeVisible();
});

test("leaving an institution from the institution menu", async ({ browser, request, school }) => {
  const s = await throwawayStudent(request, school);
  const page = await signedIn(browser, s.email, PASSWORD, "/dashboard/student");
  await page.getByRole("button", { name: new RegExp(school.name.slice(0, 18)) }).first().click();
  await page.getByText("Leave this institution").click();
  await page.getByRole("button", { name: "Leave", exact: true }).click();
  await expect(page).toHaveURL(/\/login|\/$|\/dashboard/);
  const users = await ok<any[]>(request, (await login(request, school.people.founder.email)).accessToken, "GET", "/api/users");
  expect(users.map((u) => u.email)).not.toContain(s.email);
  await page.close();
});

test("the platform admin suspends a school (members locked out) and reactivates it", async ({ browser, request }) => {
  const admin = platformAdmin();
  test.skip(!admin, "No platform admin credentials (PLATFORM_ADMIN_* in the backend env)");
  const b = await otherSchool(request);
  const page = await signedIn(browser, admin!.email, admin!.password, "/dashboard/platform");

  await page.getByRole("button", { name: `Actions for ${b.name}` }).click();
  await page.getByRole("menuitem", { name: "Suspend" }).click();
  await page.getByPlaceholder("Reason (kept in the audit log)").fill("E2E test: suspension");
  await page.getByRole("button", { name: "Suspend", exact: true }).click();
  await expect(page.getByRole("row", { name: new RegExp(b.name) }).getByText("Suspended")).toBeVisible();

  expect((await call(request, b.token, "GET", "/api/cohorts")).status, "existing session in a suspended school")
    .toBeGreaterThanOrEqual(400);
  const refused = await call(request, null, "POST", "/api/auth/login", { identifier: b.email, password: PASSWORD });
  expect(refused.status, "signing in to a suspended school").toBeGreaterThanOrEqual(400);

  await page.getByRole("button", { name: `Actions for ${b.name}` }).click();
  await page.getByRole("menuitem", { name: "Activate" }).click();
  await page.getByPlaceholder("Reason (kept in the audit log)").fill("E2E test: reactivation");
  await page.getByRole("button", { name: "Activate", exact: true }).click();
  await expect(page.getByRole("row", { name: new RegExp(b.name) }).getByText("Active", { exact: true })).toBeVisible();
  await login(request, b.email);
  await page.close();
});

test("the platform admin sees schools but not what's inside them", async ({ request, school }) => {
  const admin = platformAdmin();
  test.skip(!admin, "No platform admin credentials");
  const t = (await login(request, admin!.email, admin!.password)).accessToken;
  const list = await ok<any[]>(request, t, "GET", "/api/platform/institutions");
  expect(list.map((i) => i.name)).toContain(school.name);
  for (const path of ["/api/users", "/api/cohorts", `/api/users/${school.people.student.publicId}`,
    `/api/assignments/cohort/${school.cohort}`, "/api/conversations"]) {
    const r = await call(request, t, "GET", path);
    expect(r.status === 200 && JSON.stringify(r.body).includes(school.people.student.email), `platform admin ${path}`)
      .toBeFalsy();
  }
});

test("only platform admins reach the platform console API", async ({ request, tokenFor }) => {
  const t = await tokenFor("founder");
  for (const path of ["/api/platform/overview", "/api/platform/institutions"]) {
    expect([401, 403], path).toContain((await call(request, t, "GET", path)).status);
  }
});
