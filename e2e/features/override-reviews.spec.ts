import { test, expect } from "../support/fixtures";
import { RUN } from "../support/env";
import { call, inviteAndAccept, login, ok, registerStudent } from "../support/school";

// Override review (PRD 6.6, backend #36): when a facilitator's share of manual
// overrides goes over the alert rate (15% of at least 20 records over 30 days,
// the defaults), the owner is notified and reviews it here. This spec builds
// its own cohort, facilitator and students, so the shared school's
// facilitators are never flagged and the other specs see no new notifications.

test.describe.configure({ mode: "serial" });

let flagId = "";
let facilitatorName = "";

test("a facilitator over the override alert rate is flagged, and the owner is told", async ({ request, school, tokenFor }) => {
  test.setTimeout(180_000);
  const t = await tokenFor("founder");
  const today = new Date().toISOString().slice(0, 10);
  const later = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
  const cohort = await ok(request, t, "POST", "/api/cohorts", { name: `Gamma ${RUN}`, startDate: today, endDate: later });

  const who = { first: "Remi", last: `Override${RUN}`, email: `override-fac-${RUN}@cadence.test` };
  facilitatorName = `${who.first} ${who.last}`;
  const facilitatorId = await inviteAndAccept(request, t, who, { targetRole: "FACILITATOR" });
  await ok(request, t, "POST", "/api/facilitator-cohorts", {
    facilitatorPublicId: facilitatorId, cohortPublicId: cohort.publicId, subjectPublicId: school.subject,
  });
  const code = await ok(request, t, "POST", "/api/cohorts/invite-codes", { cohortPublicId: cohort.publicId });
  const students: { id: string; token: string }[] = [];
  for (const n of [1, 2]) {
    const s = { first: "Kemi", last: `Gamma${n}`, email: `override-st${n}-${RUN}@cadence.test` };
    const id = await registerStudent(request, code.code, s);
    students.push({ id, token: (await login(request, s.email)).accessToken });
  }

  // 10 classes, both students check in: 20 records. Then 4 corrections: 20%.
  const ft = (await login(request, who.email)).accessToken;
  const sessions: string[] = [];
  for (let i = 0; i < 10; i++) {
    const s = await ok(request, ft, "POST", "/api/sessions",
      { cohortPublicId: cohort.publicId, subjectPublicId: school.subject, expiryMinutes: 10 });
    const { code: sessionCode } = await ok(request, ft, "GET", `/api/sessions/${s.publicId}/current-code`);
    for (const st of students) await ok(request, st.token, "POST", "/api/attendance", { sessionCode });
    await ok(request, ft, "PATCH", `/api/sessions/${s.publicId}/close`);
    sessions.push(s.publicId);
  }
  for (let i = 0; i < 4; i++) {
    await ok(request, ft, "PUT", `/api/sessions/${sessions[i]}/attendance/${students[0].id}`,
      { status: "LATE", reason: "Arrived after the code changed (E2E)" });
  }

  // The re-check runs after each override commits, in the background.
  let flag: any;
  await expect.poll(async () => {
    const flags = await ok<any[]>(request, t, "GET", "/api/attendance/override-flags");
    flag = flags.find((f) => f.facilitatorPublicId === facilitatorId);
    return Boolean(flag);
  }, { message: "the founder sees the new flag", timeout: 20_000 }).toBe(true);
  expect(flag.ratePercent).toBe(20);
  flagId = flag.publicId;

  await expect.poll(async () => {
    const items = (await ok(request, t, "GET", "/api/notifications?page=0&size=100")).items as any[];
    return items.find((n) => n.type === "OVERRIDE_REVIEW_FLAGGED" && n.linkPublicId === flagId)?.linkRoute;
  }, { message: "the owner's notification links to the review page", timeout: 20_000 })
    .toBe(`/dashboard/super-admin/override-reviews/${flagId}`);
});

test("the owner opens the review from the list, acknowledges it, then resolves it with a note", async ({ as }) => {
  test.skip(!flagId, "needs the flag from the test above");
  const page = await as("founder", "/dashboard/super-admin/override-reviews");
  await expect(page.getByRole("heading", { name: "Override reviews" })).toBeVisible();
  const row = page.getByRole("row").filter({ hasText: facilitatorName });
  await expect(row.getByText("Open", { exact: true })).toBeVisible();
  await row.getByRole("link", { name: facilitatorName }).click();

  await page.waitForURL(new RegExp(`/override-reviews/${flagId}$`));
  await expect(page.getByRole("heading", { name: `Override review: ${facilitatorName}` })).toBeVisible();
  await expect(page.getByText(/4 of .+ 20 attendance records were manual overrides: 20%/)).toBeVisible();
  await expect(page.getByRole("cell", { name: `Gamma ${RUN}` })).toBeVisible();

  await page.getByRole("button", { name: "Acknowledge" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Marked as acknowledged." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Acknowledge" })).toHaveCount(0);

  await page.getByRole("button", { name: "Resolve" }).click();
  const dialog = page.getByRole("dialog", { name: "Resolve this review" });
  await dialog.getByLabel(/Note/).fill("Talked it through: the code screen froze twice.");
  await dialog.getByRole("button", { name: "Resolve" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Review resolved." })).toBeVisible();
  await expect(page.getByText("Talked it through: the code screen froze twice.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Resolve" })).toHaveCount(0);

  // Resolved reviews drop out of the list until asked for.
  await page.getByRole("link", { name: "Back to override reviews" }).click();
  await expect(page.getByRole("link", { name: facilitatorName })).toHaveCount(0);
  await page.getByRole("button", { name: /Show resolved/ }).click();
  await expect(page.getByRole("row").filter({ hasText: facilitatorName }).getByText("Resolved", { exact: true })).toBeVisible();
});

test("a cohort-scoped admin of another cohort can't open it", async ({ as, request, tokenFor }) => {
  test.skip(!flagId, "needs the flag from the first test");
  const r = await call(request, await tokenFor("admin"), "GET", `/api/attendance/override-flags/${flagId}`);
  expect(r.status).toBe(404);
  const page = await as("admin", `/dashboard/admin/override-reviews/${flagId}`);
  await expect(page.getByRole("alert").filter({ hasText: /Couldn't load this review/ })).toBeVisible();
});
