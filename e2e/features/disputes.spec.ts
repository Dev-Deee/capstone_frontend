import { test, expect } from "../support/fixtures";
import type { APIRequestContext } from "@playwright/test";
import { API_URL, RUN } from "../support/env";
import { inviteAndAccept, login, ok, registerStudent } from "../support/school";

// Disputes (B2). A student asks about a missed class and a released grade
// ("Ask about this", "My questions"); a facilitator passes one to an admin;
// an admin with MANAGE_DISPUTES upholds it; the owner declines the other.
// This spec builds its own cohort, facilitator, admin and students, so the
// shared school's people get no new notifications (the owner is told, as
// owners always are).

test.describe.configure({ mode: "serial" });

const fac = { first: "Tolu", last: `Dispute${RUN}`, email: `dispute-fac-${RUN}@cadence.test` };
const adm = { first: "Ada", last: `Dispute${RUN}`, email: `dispute-adm-${RUN}@cadence.test` };
const stu = { first: "Bisi", last: `Dispute${RUN}`, email: `dispute-st-${RUN}@cadence.test` };
const studentName = `${stu.first} ${stu.last}`;
const assignmentTitle = `Dispute essay ${RUN}`;
let classDisputeId = "";
let gradeDisputeId = "";
let sessionId = "";
let studentId = "";

async function notices(request: APIRequestContext, email: string, type: string) {
  const token = (await login(request, email)).accessToken;
  const page = await ok<{ items: any[] }>(request, token, "GET", "/api/notifications?size=50");
  return page.items.filter((n) => n.type === type);
}

test("a student asks about a missed class from their attendance", async ({ as, request, school, tokenFor }) => {
  test.setTimeout(120_000);
  const t = await tokenFor("founder");
  const today = new Date().toISOString().slice(0, 10);
  const later = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
  const cohort = await ok(request, t, "POST", "/api/cohorts", { name: `Delta ${RUN}`, startDate: today, endDate: later });
  const facId = await inviteAndAccept(request, t, fac, { targetRole: "FACILITATOR" });
  await ok(request, t, "POST", "/api/facilitator-cohorts", {
    facilitatorPublicId: facId, cohortPublicId: cohort.publicId, subjectPublicId: school.subject,
  });
  const role = await ok(request, t, "POST", "/api/admin-roles", {
    name: `Disputes ${RUN}`, description: "Answers disputes", permissions: ["MANAGE_DISPUTES"],
  });
  await inviteAndAccept(request, t, adm, { targetRole: "ADMIN", adminRolePublicId: role.publicId, cohortPublicId: cohort.publicId });
  const code = await ok(request, t, "POST", "/api/cohorts/invite-codes", { cohortPublicId: cohort.publicId });
  studentId = await registerStudent(request, code.code, stu);

  // A class the student missed: opened and closed without them.
  const ft = (await login(request, fac.email)).accessToken;
  const s = await ok(request, ft, "POST", "/api/sessions",
    { cohortPublicId: cohort.publicId, subjectPublicId: school.subject, expiryMinutes: 10 });
  await ok(request, ft, "PATCH", `/api/sessions/${s.publicId}/close`);
  sessionId = s.publicId;

  const p = await as({ email: stu.email }, "/dashboard/student/learning?tab=attendance");
  await p.getByRole("tab", { name: "Class Attendance" }).click();
  const row = p.getByRole("row").filter({ hasText: school.subjectName });
  await expect(row.getByText("Absent")).toBeVisible();
  await row.getByRole("button", { name: "Ask about this" }).click();
  const dialog = p.getByRole("dialog", { name: "Ask about this" });
  await dialog.getByLabel("Present").check();
  await dialog.getByLabel("What happened?").fill("I was there; my phone died before I could enter the code.");
  await dialog.getByRole("button", { name: "Send" }).click();
  await expect(row.getByRole("link", { name: /Asked/ })).toBeVisible();
  await expect(row.getByText("Waiting")).toBeVisible();

  await p.getByRole("link", { name: "My questions" }).first().click();
  await expect(p.getByRole("heading", { name: "My questions" })).toBeVisible();
  const link = p.getByRole("link", { name: new RegExp(school.subjectName) });
  await expect(link).toBeVisible();
  classDisputeId = (await link.getAttribute("href"))!.split("/").pop()!;

  // Reviewers are told in the app; the student isn't one of them.
  await expect.poll(async () => (await notices(request, fac.email, "DISPUTE_RAISED")).length, { timeout: 15_000 }).toBe(1);
  await expect.poll(async () => (await notices(request, adm.email, "DISPUTE_RAISED")).length, { timeout: 15_000 }).toBe(1);
  const [n] = await notices(request, fac.email, "DISPUTE_RAISED");
  expect(n.body).toContain(studentName);
  expect(n.linkRoute).toBe(`/dashboard/facilitator/disputes/${classDisputeId}`);
  expect(await notices(request, stu.email, "DISPUTE_RAISED")).toHaveLength(0);
});

test("asking twice about the same class is refused", async ({ request }) => {
  const token = (await login(request, stu.email)).accessToken;
  const res = await request.post(`${API_URL}/api/disputes`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { kind: "CLASS_ATTENDANCE", sessionPublicId: sessionId, requestedStatus: "PRESENT", reason: "Again" },
  });
  expect(res.status()).toBe(409);
});

test("the facilitator can't decline, and passes it to an admin with a note the student never sees", async ({ as, request }) => {
  const f = await as({ email: fac.email }, "/dashboard/facilitator/disputes");
  await f.getByRole("link", { name: studentName }).click();
  await expect(f.getByRole("heading", { name: studentName })).toBeVisible();
  await f.getByRole("button", { name: "Start review" }).click();
  await expect(f.getByText("Marked as in review.")).toBeVisible();
  await expect(f.getByRole("button", { name: "Uphold" })).toBeVisible();
  await expect(f.getByRole("button", { name: "Decline" })).toHaveCount(0);
  await f.getByRole("button", { name: "Pass to an admin" }).click();
  const dialog = f.getByRole("dialog", { name: "Pass to an admin" });
  await dialog.getByLabel("Note for the admins").fill("I don't remember this class well; please check the register.");
  await dialog.getByRole("button", { name: "Pass to an admin" }).click();
  await expect(f.getByText("Passed to an admin.")).toBeVisible();
  await expect(f.getByRole("button", { name: "Pass to an admin" })).toHaveCount(0);
  await expect(f.getByText("please check the register")).toHaveCount(0);
  const asFacilitator = await ok<any>(request, (await login(request, fac.email)).accessToken, "GET", `/api/disputes/${classDisputeId}`);
  expect(asFacilitator.adminNote).toBeNull();

  const s = await as({ email: stu.email }, `/dashboard/student/questions/${classDisputeId}`);
  await expect(s.getByText("Being looked at").first()).toBeVisible();
  await expect(s.getByText("please check the register")).toHaveCount(0);
});

test("the admin sees the note and upholds it; the record and the student's answer change", async ({ as, request }) => {
  const a = await as({ email: adm.email }, "/dashboard/admin/disputes");
  await a.getByRole("link", { name: studentName }).click();
  await expect(a.getByText("please check the register")).toBeVisible();
  await a.getByRole("button", { name: "Uphold" }).click();
  const dialog = a.getByRole("dialog", { name: "Uphold this dispute" });
  await expect(dialog.getByLabel("Present")).toBeChecked();
  await dialog.getByLabel("Note to the student").fill("The register shows you there.");
  await dialog.getByRole("button", { name: "Uphold" }).click();
  await expect(a.getByText("Upheld. The student has been told it was answered.")).toBeVisible();

  const ft = (await login(request, fac.email)).accessToken;
  const records = await ok<any[]>(request, ft, "GET", `/api/sessions/${sessionId}/attendance`);
  const r = records.find((x) => x.studentPublicId === studentId);
  expect(r.status).toBe("PRESENT");

  // The student is told it was answered, never how.
  await expect.poll(async () => (await notices(request, stu.email, "DISPUTE_RESOLVED")).length, { timeout: 15_000 }).toBe(1);
  const [n] = await notices(request, stu.email, "DISPUTE_RESOLVED");
  expect(`${n.title} ${n.body}`).not.toMatch(/present|upheld|declined|changed/i);
  expect(n.linkRoute).toBe(`/dashboard/student/questions/${classDisputeId}`);
  expect(await notices(request, stu.email, "ATTENDANCE_OVERRIDDEN")).toHaveLength(0);

  const s = await as({ email: stu.email }, `/dashboard/student/questions/${classDisputeId}`);
  await expect(s.getByText("Your attendance was changed. It now says Present.")).toBeVisible();
  await expect(s.getByText("The register shows you there.")).toBeVisible();
  await expect(s.getByRole("button", { name: "Withdraw question" })).toHaveCount(0);
});

test("a released grade can be questioned, and the owner declines it with a note", async ({ as, request, school }) => {
  test.setTimeout(120_000);
  const ft = (await login(request, fac.email)).accessToken;
  // The student's cohort, from their own profile.
  const st = (await login(request, stu.email)).accessToken;
  const me = await ok<any>(request, st, "GET", "/api/users/me");
  const a = await ok(request, ft, "POST", "/api/assignments", {
    cohortPublicId: me.cohortPublicId, subjectPublicId: school.subject, title: assignmentTitle,
    description: "A short essay", deadline: new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 19),
    gradingType: "MARKS", maxMarks: 20,
  });
  await ok(request, ft, "PATCH", `/api/assignments/${a.publicId}/publish`);
  const mine = await ok<any[]>(request, st, "GET", "/api/submissions/mine");
  const sub = mine.find((x) => x.assignmentPublicId === a.publicId);
  const handIn = await request.post(`${API_URL}/api/submissions/${sub.publicId}/submit`, {
    headers: { Authorization: `Bearer ${st}` }, multipart: { submissionType: "LINK", linkUrl: "https://example.com/essay" },
  });
  expect(handIn.status()).toBeLessThan(300);
  await ok(request, ft, "POST", `/api/submissions/${sub.publicId}/review`, { decision: "ACCEPT", score: 9, feedback: "Thin on examples." });
  await ok(request, ft, "POST", `/api/assignments/${a.publicId}/release-grades`);

  const p = await as({ email: stu.email }, "/dashboard/student/learning?tab=assignments");
  const item = p.getByRole("listitem").filter({ hasText: assignmentTitle });
  await expect(item.getByText(/Grade: 9/)).toBeVisible();
  await item.getByRole("button", { name: "Ask about this" }).click();
  const dialog = p.getByRole("dialog", { name: "Ask about this" });
  await dialog.getByLabel("What happened?").fill("The second part was marked as missing, but it's on page 2.");
  await dialog.getByRole("button", { name: "Send" }).click();
  await expect(item.getByText("Waiting")).toBeVisible();
  const mineQ = await ok<any[]>(request, st, "GET", "/api/disputes/mine");
  gradeDisputeId = mineQ.find((d) => d.kind === "GRADE").publicId;

  const o = await as("founder", `/dashboard/super-admin/disputes/${gradeDisputeId}`);
  await expect(o.getByRole("heading", { name: studentName })).toBeVisible();
  await o.getByRole("button", { name: "Decline" }).click();
  const decline = o.getByRole("dialog", { name: "Decline this dispute" });
  await expect(decline.getByRole("button", { name: "Decline" })).toBeDisabled();
  await decline.getByLabel("Why it isn't upheld").fill("Page 2 was checked; the second part answers a different question.");
  await decline.getByRole("button", { name: "Decline" }).click();
  await expect(o.getByText("Declined. The student has been told it was answered.")).toBeVisible();

  const s = await as({ email: stu.email }, `/dashboard/student/questions/${gradeDisputeId}`);
  await expect(s.getByText("Your grade stays as it was.")).toBeVisible();
  await expect(s.getByText("answers a different question")).toBeVisible();
});

test("a student can withdraw a question while it's waiting, and the home page shows their questions", async ({ as, request, school }) => {
  const ft = (await login(request, fac.email)).accessToken;
  const st = (await login(request, stu.email)).accessToken;
  const me = await ok<any>(request, st, "GET", "/api/users/me");
  const s2 = await ok(request, ft, "POST", "/api/sessions",
    { cohortPublicId: me.cohortPublicId, subjectPublicId: school.subject, expiryMinutes: 10 });
  await ok(request, ft, "PATCH", `/api/sessions/${s2.publicId}/close`);
  const d = await ok(request, st, "POST", "/api/disputes",
    { kind: "CLASS_ATTENDANCE", sessionPublicId: s2.publicId, requestedStatus: "LATE", reason: "I came in late, not absent." });

  const p = await as({ email: stu.email }, `/dashboard/student/questions/${d.publicId}`);
  await p.getByRole("button", { name: "Withdraw question" }).click();
  await p.getByRole("dialog", { name: "Withdraw this question?" }).getByRole("button", { name: "Withdraw" }).click();
  await expect(p.getByText(/You withdrew this on/)).toBeVisible();

  await p.goto("/dashboard/student");
  const panel = p.locator("section").filter({ has: p.getByRole("heading", { name: "My questions" }) });
  await expect(panel.first()).toBeVisible();
  await expect(panel.first().getByText("Nothing waiting for an answer.")).toBeVisible();
});
