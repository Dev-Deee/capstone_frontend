import { test, expect } from "../support/fixtures";
import type { APIRequestContext } from "@playwright/test";
import { API_URL, RUN } from "../support/env";
import { call, ok, type School } from "../support/school";

// An assignment's whole life: created in the UI, handed in, extension asked for
// and approved, sent back for a redo, handed in again, graded, grades released,
// regraded, closed. Plus the checks that keep people out of each other's work.
test.describe.configure({ mode: "serial" });

const title = `Essay ${RUN}`;
let assignmentId = "";

const localInput = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

// Hands in a link the way the web app does (multipart form).
async function handInLink(request: APIRequestContext, token: string, submissionId: string, linkUrl: string) {
  const res = await request.post(`${API_URL}/api/submissions/${submissionId}/submit`, {
    headers: { Authorization: `Bearer ${token}` }, multipart: { submissionType: "LINK", linkUrl },
  });
  return { status: res.status(), body: await res.text() };
}

async function submissionOf(request: APIRequestContext, token: string, school: School, who: "student" | "student2") {
  const rows = await ok<any[]>(request, token, "GET", `/api/assignments/${assignmentId}/submissions`);
  return rows.find((r) => r.studentPublicId === school.people[who].publicId);
}

test("facilitator creates and publishes an assignment from the UI", async ({ as, request, school, tokenFor }) => {
  const f = await as("facilitator", "/dashboard/facilitator/classes?tab=assignments");
  await f.getByRole("button", { name: "New assignment" }).click();
  await f.getByPlaceholder("e.g. Build a REST API").fill(title);
  await f.getByPlaceholder("What students need to do and hand in…").fill("Write 500 words on why attendance matters.");
  const form = f.locator("form").filter({ has: f.getByPlaceholder("e.g. Build a REST API") });
  await form.locator("select").filter({ hasText: "Select cohort…" }).selectOption({ label: school.cohortName });
  await form.locator("select").filter({ hasText: "Select subject…" }).selectOption({ label: school.subjectName });
  await form.locator('input[type="datetime-local"]').first().fill(localInput(new Date(Date.now() + 3 * 864e5)));
  await form.getByLabel("Resubmissions allowed").fill("1");
  await form.locator("select").filter({ hasText: "Pass or fail" }).selectOption("MARKS");
  await form.getByLabel("Marks out of").fill("20");
  await form.getByRole("button", { name: /now/i }).first().click();
  await form.getByRole("button", { name: "Create and publish" }).click();
  await expect(f.getByText(title).first()).toBeVisible();

  const list = await ok<any[]>(request, await tokenFor("facilitator"), "GET", `/api/assignments/cohort/${school.cohort}`);
  const a = list.find((x) => x.title === title);
  expect(a.status).toMatch(/OPEN|PUBLISHED/);
  assignmentId = a.publicId;
});

test("a draft stays hidden from students", async ({ request, school, tokenFor }) => {
  const t = await tokenFor("facilitator");
  const draft = await ok(request, t, "POST", "/api/assignments", {
    cohortPublicId: school.cohort, subjectPublicId: school.subject, title: `Draft ${RUN}`,
    description: "Not yet", deadline: new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 19),
  });
  const mine = await ok<any[]>(request, await tokenFor("student"), "GET", "/api/submissions/mine");
  expect(JSON.stringify(mine)).not.toContain(draft.publicId);
  const direct = await call(request, await tokenFor("student"), "GET", `/api/assignments/${draft.publicId}`);
  expect(direct.status === 200 && JSON.stringify(direct.body).includes("Not yet"), "student reading a draft").toBeFalsy();
});

test("the student hands in a link", async ({ as }) => {
  const s = await as("student", "/dashboard/student/learning?tab=assignments");
  await expect(s.getByText(title).first()).toBeVisible();
  await s.getByRole("button", { name: "Hand in", exact: true }).click();
  await s.getByPlaceholder("https://…").fill("https://example.com/essay-v1");
  await s.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(s.getByRole("button", { name: "Hand in", exact: true })).toHaveCount(0);
});

test("handing in something that isn't a web link is refused", async ({ request, school, tokenFor }) => {
  const t = await tokenFor("student2");
  const sub = await submissionOf(request, await tokenFor("facilitator"), school, "student2");
  for (const bad of ["javascript:alert(1)", "not a url", "ftp://example.com/x", ""]) {
    const r = await handInLink(request, t, sub.publicId, bad);
    expect(r.status, `link "${bad}"`).toBeGreaterThanOrEqual(400);
    expect(r.status, `link "${bad}" should be a 4xx`).toBeLessThan(500);
  }
});

test("a student can't hand in or read someone else's submission", async ({ request, school, tokenFor }) => {
  const other = await submissionOf(request, await tokenFor("facilitator"), school, "student");
  const t = await tokenFor("student2");
  const r = await handInLink(request, t, other.publicId, "https://evil.example.com");
  expect(r.status, "handing in for someone else").toBeGreaterThanOrEqual(400);
  expect((await call(request, t, "GET", `/api/assignments/${assignmentId}/submissions`)).status, "student listing all submissions")
    .toBeGreaterThanOrEqual(400);
  expect((await call(request, t, "POST", `/api/submissions/${other.publicId}/review`, { decision: "ACCEPT", score: 20 })).status,
    "student grading").toBeGreaterThanOrEqual(400);
});

test("student 2 asks for more time; the facilitator approves it in the UI", async ({ as, request, school, tokenFor }) => {
  const s = await as("student2", "/dashboard/student/learning?tab=assignments");
  await s.getByRole("button", { name: "Ask for more time" }).first().click();
  await s.locator('input[type="datetime-local"]').fill(localInput(new Date(Date.now() + 6 * 864e5)));
  await s.getByPlaceholder("Reason for extension…").fill("I was ill this week (E2E).");
  await s.locator("form").filter({ has: s.getByPlaceholder("Reason for extension…") }).getByRole("button").last().click();
  await expect(s.getByText(/requested|pending|sent/i).first()).toBeVisible();

  const f = await as("facilitator", "/dashboard/facilitator/classes?tab=assignments");
  await expect(f.getByText(/I was ill this week/)).toBeVisible();
  await f.getByRole("button", { name: "Review", exact: true }).first().click();
  await f.getByPlaceholder("Note to the student (optional)…").fill("Get well soon.");
  await f.getByRole("button", { name: "Approve", exact: true }).click();
  await expect(f.getByText("Extension approved.")).toBeVisible();

  const sub = await submissionOf(request, await tokenFor("facilitator"), school, "student2");
  expect(new Date(sub.effectiveDeadline).getTime()).toBeGreaterThan(Date.now() + 5 * 864e5);
});

test("the facilitator sends the work back for a redo; the student hands in again", async ({ as, request, school, tokenFor }) => {
  const f = await as("facilitator", `/dashboard/facilitator/assignments/${assignmentId}/review`);
  await f.getByText(`${school.people.student.first} ${school.people.student.last}`).first().click();
  await f.getByPlaceholder("What went well, what to improve").fill("Good start; add your sources.");
  await f.getByRole("button", { name: "Send back" }).click();
  await expect(f.getByText(/sent back/i).first()).toBeVisible();

  const s = await as("student", "/dashboard/student/learning?tab=assignments");
  await expect(s.getByText(/add your sources/).first()).toBeVisible();
  await s.getByRole("button", { name: /Hand in again/ }).click();
  await s.getByPlaceholder("https://…").fill("https://example.com/essay-v2");
  await s.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(s.getByRole("button", { name: /Hand in again/ })).toHaveCount(0);

  const sub = await submissionOf(request, await tokenFor("facilitator"), school, "student");
  expect(sub.linkUrl).toBe("https://example.com/essay-v2");
  expect(sub.attempts.length).toBeGreaterThanOrEqual(1);
});

test("grading: impossible scores are refused; a real grade is hidden until released", async ({ request, school, tokenFor }) => {
  const t = await tokenFor("facilitator");
  const sub = await submissionOf(request, t, school, "student");
  for (const score of [21, -1, 1e9]) {
    const r = await call(request, t, "POST", `/api/submissions/${sub.publicId}/review`, { decision: "ACCEPT", score, feedback: "x" });
    expect(r.status, `score ${score} out of 20`).toBeGreaterThanOrEqual(400);
    expect(r.status).toBeLessThan(500);
  }
  // Another facilitator who doesn't teach this class can't grade it.
  const outsider = await call(request, await tokenFor("facilitator2"), "POST", `/api/submissions/${sub.publicId}/review`,
    { decision: "ACCEPT", score: 1, feedback: "not mine" });
  expect(outsider.status, "facilitator from another class grading").toBeGreaterThanOrEqual(400);
});

test("accept with a grade in the UI, release grades, and the student sees it", async ({ as, school }) => {
  const f = await as("facilitator", `/dashboard/facilitator/assignments/${assignmentId}/review`);
  await f.getByText(`${school.people.student.first} ${school.people.student.last}`).first().click();
  await f.getByLabel("Grade").fill("15");
  await f.getByPlaceholder("What went well, what to improve").fill("Much better, well sourced.");
  await f.getByRole("button", { name: "Accept" }).click();
  await expect(f.getByText(/accepted/).first()).toBeVisible();

  const before = await as("student", "/dashboard/student/learning?tab=assignments");
  await expect(before.getByText(/15\s*\/\s*20/)).toHaveCount(0);

  await f.getByRole("button", { name: /Release grades/ }).click();
  await expect(f.getByText(/Grades released to 1 student/)).toBeVisible();

  const s = await as("student", "/dashboard/student/learning?tab=assignments");
  await expect(s.getByText(/15\s*(\/|out of)\s*20/).first()).toBeVisible();
  await s.goto("/dashboard/notifications");
  await expect(s.getByText(/grade|released/i).first()).toBeVisible();
});

test("a regrade needs a reason and is recorded", async ({ request, school, tokenFor }) => {
  const t = await tokenFor("facilitator");
  const sub = await submissionOf(request, t, school, "student");
  const noReason = await call(request, t, "PATCH", `/api/submissions/${sub.publicId}/grade`, { score: 17, reason: "" });
  expect(noReason.status).toBeGreaterThanOrEqual(400);
  await ok(request, t, "PATCH", `/api/submissions/${sub.publicId}/grade`, { score: 17, reason: "Missed a section when marking" });
  expect((await submissionOf(request, t, school, "student")).score).toBe(17);
});

test("the founder sees the assignment in the institution-wide review list", async ({ as }) => {
  const p = await as("founder", "/dashboard/super-admin/assignments");
  await expect(p.getByText(title).first()).toBeVisible();
  await p.getByRole("row", { name: new RegExp(title) }).getByRole("link").first().click();
  await expect(p).toHaveURL(/\/dashboard\/super-admin\/assignments\/.+\/review/);
  await expect(p.getByText(/Reviewed|Waiting/).first()).toBeVisible();
});

test("closing early stops new hand-ins", async ({ as, request, school, tokenFor }) => {
  const f = await as("facilitator", "/dashboard/facilitator/classes?tab=assignments");
  await f.getByRole("button", { name: `Actions for ${title}` }).click();
  await f.getByRole("menuitem", { name: "Close early" }).click();
  await f.getByRole("button", { name: /Close/ }).last().click().catch(() => {});
  await expect.poll(async () => (await ok(request, await tokenFor("facilitator"), "GET", `/api/assignments/${assignmentId}`)).status)
    .toBe("CLOSED");
  const sub = await submissionOf(request, await tokenFor("facilitator"), school, "student2");
  const r = await handInLink(request, await tokenFor("student2"), sub.publicId, "https://example.com/too-late");
  expect(r.status, "handing in after closing").toBeGreaterThanOrEqual(400);
});
