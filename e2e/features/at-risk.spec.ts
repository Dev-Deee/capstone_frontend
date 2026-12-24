import { test, expect } from "../support/fixtures";
import { RUN } from "../support/env";
import { call, inviteAndAccept, ok, registerStudent } from "../support/school";

// At-risk attendance flags (backend B1, #43). The nightly job is off by
// default (#46), so start the backend for this spec with
//   AT_RISK_ENABLED=true AT_RISK_CRON='*/20 * * * * *'
// This spec builds its own cohort, facilitator and two students: one attends
// four classes and one misses all four, which is under the 75% minimum and
// three or more in a row. Students never see flags.

test.describe.configure({ mode: "serial" });

let facilitator = { email: "", name: "" };
let absent = { id: "", name: "", token: "" };
let cohortName = "";

test("a student who misses every class is flagged overnight, and their facilitator is told", async ({ request, school, tokenFor }) => {
  test.setTimeout(180_000);
  const t = await tokenFor("founder");
  const today = new Date().toISOString().slice(0, 10);
  const later = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
  cohortName = `Delta ${RUN}`;
  const cohort = await ok(request, t, "POST", "/api/cohorts", { name: cohortName, startDate: today, endDate: later });

  const fac = { first: "Bola", last: `AtRisk${RUN}`, email: `atrisk-fac-${RUN}@cadence.test` };
  facilitator = { email: fac.email, name: `${fac.first} ${fac.last}` };
  const facId = await inviteAndAccept(request, t, fac, { targetRole: "FACILITATOR" });
  await ok(request, t, "POST", "/api/facilitator-cohorts", {
    facilitatorPublicId: facId, cohortPublicId: cohort.publicId, subjectPublicId: school.subject,
  });
  const code = await ok(request, t, "POST", "/api/cohorts/invite-codes", { cohortPublicId: cohort.publicId });
  const present = { first: "Ada", last: `Delta${RUN}`, email: `atrisk-st1-${RUN}@cadence.test` };
  const away = { first: "Tolu", last: `Delta${RUN}`, email: `atrisk-st2-${RUN}@cadence.test` };
  await registerStudent(request, code.code, present);
  absent.id = await registerStudent(request, code.code, away);
  absent.name = `${away.first} ${away.last}`;
  const presentToken = (await ok(request, null, "POST", "/api/auth/login", { email: present.email, password: school.password })).accessToken;
  absent.token = (await ok(request, null, "POST", "/api/auth/login", { email: away.email, password: school.password })).accessToken;

  const ft = (await ok(request, null, "POST", "/api/auth/login", { email: fac.email, password: school.password })).accessToken;
  for (let i = 0; i < 4; i++) {
    const s = await ok(request, ft, "POST", "/api/sessions",
      { cohortPublicId: cohort.publicId, subjectPublicId: school.subject, expiryMinutes: 10 });
    const { code: sessionCode } = await ok(request, ft, "GET", `/api/sessions/${s.publicId}/current-code`);
    await ok(request, presentToken, "POST", "/api/attendance", { sessionCode });
    await ok(request, ft, "PATCH", `/api/sessions/${s.publicId}/close`);
  }

  const flagsOf = async () => (await ok<any[]>(request, ft, "GET", "/api/attendance/at-risk-flags"))
    .filter((f) => f.studentPublicId === absent.id).map((f) => f.flagType).sort();
  await expect.poll(flagsOf, {
    message: "flags for the absent student (is the backend running with AT_RISK_ENABLED=true and a fast AT_RISK_CRON?)",
    timeout: 90_000, intervals: [5_000],
  }).toEqual(["CONSECUTIVE_ABSENCES", "LOW_ATTENDANCE"]);

  // One notification for the night, and it opens the facilitator's list.
  await expect.poll(async () => {
    const items = (await ok(request, ft, "GET", "/api/notifications?page=0&size=100")).items as any[];
    return items.filter((n) => n.type === "AT_RISK_FLAG_RAISED").map((n) => n.linkRoute);
  }, { message: "the facilitator's notification", timeout: 20_000 }).toEqual(["/dashboard/facilitator/at-risk"]);
});

test("the facilitator filters the list, acknowledges a flag and resolves it with a note", async ({ as }) => {
  test.skip(!absent.id, "needs the flags from the test above");
  const page = await as({ email: facilitator.email }, "/dashboard/facilitator");
  await page.getByRole("link", { name: "At-risk attendance" }).first().click();
  await page.waitForURL(/\/dashboard\/facilitator\/at-risk$/);
  await expect(page.getByRole("heading", { name: "At-risk attendance" })).toBeVisible();

  const rows = page.getByRole("row").filter({ hasText: absent.name });
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: "Missed in a row" })).toContainText("Missed the last 4 sessions in a row");
  await expect(rows.filter({ hasText: "Low attendance" })).toContainText("Attended 0 of 4 sessions");

  await rows.filter({ hasText: "Low attendance" }).getByRole("link", { name: absent.name }).click();
  await expect(page.getByRole("heading", { name: absent.name })).toBeVisible();
  await expect(page.getByText(`${cohortName} ·`, { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Acknowledge" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Marked as acknowledged." })).toBeVisible();

  await page.getByRole("button", { name: "Resolve" }).click();
  const dialog = page.getByRole("dialog", { name: "Resolve this flag" });
  await dialog.getByLabel(/Note/).fill("Spoke to Tolu: travel trouble this week, sorted.");
  await dialog.getByRole("button", { name: "Resolve" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Flag resolved." })).toBeVisible();
  await expect(page.getByText("Spoke to Tolu: travel trouble this week, sorted.")).toBeVisible();

  // Back on the list, the default filter hides resolved flags; "Resolved" shows it.
  await page.getByRole("link", { name: "Back to at-risk attendance" }).click();
  await expect(page.getByRole("row").filter({ hasText: absent.name })).toHaveCount(1);
  await page.getByLabel("Status").selectOption("RESOLVED");
  await expect(page.getByRole("row").filter({ hasText: absent.name })).toHaveCount(1);
  await expect(page.getByRole("row").filter({ hasText: absent.name })).toContainText("Low attendance");
});

test("students don't see flags, and a cohort admin without the permission sees none of this cohort's", async ({ as, request, tokenFor }) => {
  test.skip(!absent.id, "needs the flags from the first test");
  expect((await call(request, absent.token, "GET", "/api/attendance/at-risk-flags")).status).toBe(403);
  const adminList = await ok<any[]>(request, await tokenFor("admin"), "GET", "/api/attendance/at-risk-flags");
  expect(adminList.filter((f) => f.studentPublicId === absent.id)).toHaveLength(0);

  // The owner sees them, cohort filter included.
  const page = await as("founder", "/dashboard/super-admin/at-risk");
  await page.getByLabel("Cohort").selectOption({ label: cohortName });
  await page.getByLabel("Status").selectOption("ALL");
  await expect(page.getByRole("row").filter({ hasText: absent.name })).toHaveCount(2);
});
