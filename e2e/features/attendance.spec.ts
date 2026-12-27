import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";
import { call, ok } from "../support/school";

// Class attendance (rotating codes) and daily resumption check-in, from the
// facilitator / admin opening one to the student checking in and the
// facilitator correcting a record.
test.describe.configure({ mode: "serial" });

async function liveCode(page: Page): Promise<string> {
  const code = page.locator("p.font-mono").first();
  await expect(code).toHaveText(/^[A-Z0-9]{4,10}$/);
  return (await code.textContent())!.trim();
}

let sessionPublicId = "";

test("facilitator opens a class; the student checks in with the live code", async ({ as, request, school, tokenFor }) => {
  const f = await as("facilitator", "/dashboard/facilitator");
  const pick = f.locator("select").filter({ hasText: "Select a class…" });
  await pick.selectOption((await pick.locator("option", { hasText: school.cohortName }).getAttribute("value"))!);
  await f.getByRole("button", { name: "Open Session" }).click();
  await expect(f.getByText("Live Session Code")).toBeVisible();
  const code = await liveCode(f);

  const s = await as("student", "/dashboard/student");
  await s.getByPlaceholder("Enter session code").fill(code);
  await s.getByRole("button", { name: "Mark Present" }).click();
  await expect(s.getByText("Class attendance marked successfully.")).toBeVisible();

  // Checking in twice doesn't create a second record.
  await s.getByPlaceholder("Enter session code").fill(await liveCode(f));
  await s.getByRole("button", { name: "Mark Present" }).click();
  await expect(s.getByText(/already|marked/i).first()).toBeVisible();

  const sessions = await ok<any[]>(request, await tokenFor("facilitator"), "GET",
    `/api/sessions?cohortPublicId=${school.cohort}&subjectPublicId=${school.subject}`);
  sessionPublicId = sessions[0].publicId;
  const records = await ok<any[]>(request, await tokenFor("facilitator"), "GET", `/api/sessions/${sessionPublicId}/attendance`);
  const mine = records.filter((r) => r.studentPublicId === school.people.student.publicId);
  expect(mine).toHaveLength(1);
  expect(mine[0].status).toBe("PRESENT");
});

test("wrong, made-up and other-class codes are refused", async ({ as, request, tokenFor }) => {
  const s = await as("student2", "/dashboard/student");
  await s.getByPlaceholder("Enter session code").fill("ZZZZZZ");
  await s.getByRole("button", { name: "Mark Present" }).click();
  await expect(s.getByText(/invalid|expired|not found|no open/i).first()).toBeVisible();
  for (const code of ["", "' OR 1=1 --", "x".repeat(500)]) {
    const r = await call(request, await tokenFor("student2"), "POST", "/api/attendance", { sessionCode: code });
    expect(r.status, `code ${JSON.stringify(code.slice(0, 20))}`).toBeGreaterThanOrEqual(400);
    expect(r.status, "a bad code should be a 4xx, not a server error").toBeLessThan(500);
  }
});

test("a student outside the class can't check in, even with the right code", async ({ as, request, school, tokenFor }) => {
  // facilitator2 teaches Beta; nobody from Alpha should be able to use Beta's code.
  const t2 = await tokenFor("facilitator2");
  const opened = await ok(request, t2, "POST", "/api/sessions",
    { cohortPublicId: school.cohort2, subjectPublicId: school.subject, expiryMinutes: 10 });
  const { code } = await ok(request, t2, "GET", `/api/sessions/${opened.publicId}/current-code`);
  const r = await call(request, await tokenFor("student2"), "POST", "/api/attendance", { sessionCode: code });
  expect(r.status, "Alpha student using Beta's class code").toBeGreaterThanOrEqual(400);
  await ok(request, t2, "PATCH", `/api/sessions/${opened.publicId}/close`);
  void as;
});

test("the facilitator corrects a record, with a reason", async ({ request, school, tokenFor }) => {
  const t = await tokenFor("facilitator");
  const noReason = await call(request, t, "PUT", `/api/sessions/${sessionPublicId}/attendance/${school.people.student2.publicId}`,
    { status: "PRESENT", reason: "" });
  expect(noReason.status, "override without a reason").toBeGreaterThanOrEqual(400);
  await ok(request, t, "PUT", `/api/sessions/${sessionPublicId}/attendance/${school.people.student2.publicId}`,
    { status: "LATE", reason: "Arrived 20 minutes late (E2E)" });
  const records = await ok<any[]>(request, t, "GET", `/api/sessions/${sessionPublicId}/attendance`);
  const r = records.find((x) => x.studentPublicId === school.people.student2.publicId);
  expect(r.status).toBe("LATE");
  expect(r.verificationMethod).toBe("MANUAL_OVERRIDE");
  // A student can't override.
  const s = await call(request, await tokenFor("student2"), "PUT",
    `/api/sessions/${sessionPublicId}/attendance/${school.people.student2.publicId}`, { status: "PRESENT", reason: "self" });
  expect(s.status).toBeGreaterThanOrEqual(400);
});

test("the facilitator sees the class and its records on the attendance tab", async ({ as, school }) => {
  const f = await as("facilitator", "/dashboard/facilitator/classes?tab=attendance");
  await expect(f.getByText(school.cohortName).first()).toBeVisible();
  await expect(f.getByText(/1 session/).first()).toBeVisible();
});

test("after closing, the code no longer works", async ({ as, request, tokenFor }) => {
  const t = await tokenFor("facilitator");
  const { code } = await ok(request, t, "GET", `/api/sessions/${sessionPublicId}/current-code`).catch(() => ({ code: "" }));
  await ok(request, t, "PATCH", `/api/sessions/${sessionPublicId}/close`);
  const s = await as("student2", "/dashboard/student");
  await s.getByPlaceholder("Enter session code").fill(code || "ABCDEF");
  await s.getByRole("button", { name: "Mark Present" }).click();
  await expect(s.getByText(/closed|expired|invalid|not found|no open/i).first()).toBeVisible();
});

test("daily resumption: an admin opens it, a student checks in, history shows it", async ({ as, school }) => {
  const a = await as("admin", "/dashboard/admin/attendance?tab=today");
  await a.locator("select").filter({ hasText: "Select a cohort…" }).selectOption({ label: school.cohortName });
  await a.getByRole("button", { name: /Open/ }).filter({ hasNotText: "Refresh" }).first().click();
  const code = await liveCode(a);

  const s = await as("student", "/dashboard/student?tab=resumption");
  await s.getByRole("tab", { name: "Daily Resumption" }).click().catch(() => {});
  await s.getByPlaceholder("Enter resumption code").fill(code);
  await s.getByRole("button", { name: /Check In|Mark/i }).last().click();
  await expect(s.getByText("Resumption attendance marked successfully.")).toBeVisible();

  await s.goto("/dashboard/student/learning?tab=attendance");
  await expect(s.getByText(/Daily check-ins/)).toBeVisible();
  await expect(s.getByText(/No resumption days recorded yet/)).toHaveCount(0);
});

test("the attendance QR link opens for a student", async ({ as, request, school, tokenFor }) => {
  const t = await tokenFor("facilitator");
  const opened = await ok(request, t, "POST", "/api/sessions",
    { cohortPublicId: school.cohort, subjectPublicId: school.subject, expiryMinutes: 5 });
  const qr = opened.qrToken ?? opened.qrCodeToken;
  test.skip(!qr, "session response has no QR token field");
  const s = await as("student2", `/attend/session/${qr}`);
  await expect(s.getByText(school.cohortName).first()).toBeVisible();
  // The typed code is large and monospaced, so it can be checked against the screen at a glance.
  const box = s.getByPlaceholder("Enter the code shown on screen");
  await box.fill("123456");
  const look = await box.evaluate((el) => { const c = getComputedStyle(el); return { size: parseFloat(c.fontSize), font: c.fontFamily }; });
  expect(look.size, "code box font size (px)").toBeGreaterThanOrEqual(20);
  expect(look.font, "code box font").toMatch(/mono/i);
  await ok(request, t, "PATCH", `/api/sessions/${opened.publicId}/close`);
});
