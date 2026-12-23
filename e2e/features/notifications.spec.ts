import { test, expect } from "../support/fixtures";
import type { APIRequestContext } from "@playwright/test";
import { API_URL, RUN } from "../support/env";
import { call, ok, throwawayStudent } from "../support/school";

// Notifications: the bell and page, mark read, message notifications that
// collapse per conversation, and the automatic nudges. The nudge job must run
// often for these to finish quickly: start the backend with
// NUDGES_CRON='*/20 * * * * *' (the default is every 5 minutes).

async function notificationsOf(request: APIRequestContext, token: string) {
  return (await ok(request, token, "GET", "/api/notifications?page=0&size=100")).items as any[];
}

const iso = (msFromNow: number) => new Date(Date.now() + msFromNow).toISOString().slice(0, 19);

test("due-soon reminder: sent once to students who haven't handed in, and it opens the right list", async ({ as, request, school, tokenFor }) => {
  test.setTimeout(150_000);
  const t = await tokenFor("facilitator");
  const title = `Due tonight ${RUN}`;
  const a = await ok(request, t, "POST", "/api/assignments", { cohortPublicId: school.cohort, subjectPublicId: school.subject,
    title, description: "Short one", deadline: iso(10 * 3600e3) });
  await ok(request, t, "PATCH", `/api/assignments/${a.publicId}/publish`);

  // student hands in straight away; student2 doesn't.
  const rows = await ok<any[]>(request, t, "GET", `/api/assignments/${a.publicId}/submissions`);
  const sub = rows.find((r) => r.studentPublicId === school.people.student.publicId);
  const handedIn = await request.post(`${API_URL}/api/submissions/${sub.publicId}/submit`, {
    headers: { Authorization: `Bearer ${await tokenFor("student")}` }, multipart: { submissionType: "LINK", linkUrl: "https://example.com/done" } });
  expect(handedIn.ok()).toBeTruthy();

  const s2 = await tokenFor("student2");
  const dueSoon = (list: any[]) => list.filter((n) => n.type === "ASSIGNMENT_DUE_SOON" && n.linkPublicId === a.publicId);
  await expect.poll(async () => dueSoon(await notificationsOf(request, s2)).length,
    { message: "due-soon reminder for student2 (is NUDGES_CRON fast?)", timeout: 90_000, intervals: [5_000] }).toBe(1);

  // Another run of the job doesn't send it again; the student who handed in never gets one.
  await new Promise((r) => setTimeout(r, 25_000));
  expect(dueSoon(await notificationsOf(request, s2))).toHaveLength(1);
  expect(dueSoon(await notificationsOf(request, await tokenFor("student")))).toHaveLength(0);

  const page = await as("student2", "/dashboard/notifications");
  await page.getByText(`Due soon: ${title}`).click();
  await expect(page).toHaveURL(/\/dashboard\/student\/learning\?tab=assignments&show=due/);
  await expect(page.getByText(title).first()).toBeVisible();
});

test("redo reminder: work sent back with a redo date tomorrow gets one reminder", async ({ request, school, tokenFor }) => {
  test.setTimeout(150_000);
  const t = await tokenFor("facilitator");
  const a = await ok(request, t, "POST", "/api/assignments", { cohortPublicId: school.cohort, subjectPublicId: school.subject,
    title: `Redo me ${RUN}`, description: "x", deadline: iso(3 * 864e5), maxResubmissions: 2 });
  await ok(request, t, "PATCH", `/api/assignments/${a.publicId}/publish`);
  const rows = await ok<any[]>(request, t, "GET", `/api/assignments/${a.publicId}/submissions`);
  const sub = rows.find((r) => r.studentPublicId === school.people.student2.publicId);
  const r = await request.post(`${API_URL}/api/submissions/${sub.publicId}/submit`, {
    headers: { Authorization: `Bearer ${await tokenFor("student2")}` }, multipart: { submissionType: "LINK", linkUrl: "https://example.com/v1" } });
  expect(r.ok()).toBeTruthy();
  await ok(request, t, "POST", `/api/submissions/${sub.publicId}/review`,
    { decision: "REDO", feedback: "Needs sources", redoDueAt: iso(10 * 3600e3) });

  const s2 = await tokenFor("student2");
  await expect.poll(async () => (await notificationsOf(request, s2))
    .filter((n) => n.type === "REDO_DUE_SOON" && n.linkPublicId === a.publicId).length,
    { message: "redo reminder", timeout: 90_000, intervals: [5_000] }).toBe(1);
  // They were also told it was sent back.
  expect((await notificationsOf(request, s2)).some((n) => n.type === "SUBMISSION_SENT_BACK")).toBeTruthy();
});

test("new-message notifications collapse to one per conversation while unread", async ({ request, school, tokenFor }) => {
  const s = await throwawayStudent(request, school);
  const f = await tokenFor("facilitator");
  const convo = await ok(request, f, "POST", "/api/conversations", { userPublicId: s.publicId });
  for (let i = 1; i <= 3; i++) {
    await ok(request, f, "POST", `/api/conversations/${convo.publicId}/messages`, { body: `Message ${i} ${RUN}` });
  }
  await expect.poll(async () => (await notificationsOf(request, s.accessToken))
    .filter((n) => n.type === "NEW_MESSAGE").length).toBe(1);
  const unread = await ok(request, s.accessToken, "GET", "/api/conversations/unread-count");
  expect(unread.count).toBe(3);
});

test("the bell shows the unread count; opening one marks it read; 'mark all read' clears it", async ({ as, request, school, tokenFor }) => {
  const s = await throwawayStudent(request, school);
  const f = await tokenFor("facilitator");
  const convo = await ok(request, f, "POST", "/api/conversations", { userPublicId: s.publicId });
  await ok(request, f, "POST", `/api/conversations/${convo.publicId}/messages`, { body: `Ping ${RUN}` });
  await ok(request, await tokenFor("founder"), "POST", "/api/announcements",
    { title: `Bell test ${RUN}`, body: "Hello all", cohortPublicIds: [school.cohort] });
  await expect.poll(async () => (await ok(request, s.accessToken, "GET", "/api/notifications/unread-count")).count).toBe(2);

  const page = await as({ email: s.email }, "/dashboard/student");
  const bell = page.getByRole("button", { name: "Notifications" });
  await expect(bell).toContainText("2");
  await bell.click();
  await page.getByText(`New message from`).first().click();
  await expect(page).toHaveURL(/\/dashboard\/messages/);
  // Check the one that was opened (nudges for open assignments can arrive meanwhile).
  await expect.poll(async () => (await notificationsOf(request, s.accessToken))
    .find((n) => n.type === "NEW_MESSAGE")?.read).toBe(true);

  const before = new Date().toISOString();
  await page.getByRole("button", { name: "Notifications" }).click();
  await page.getByRole("button", { name: /Mark all read/i }).click();
  await expect.poll(async () => (await notificationsOf(request, s.accessToken))
    .filter((n) => n.createdAt < before.slice(0, 19) && !n.read).length).toBe(0);
});

test("notifications belong to their owner", async ({ request, tokenFor }) => {
  const mine = await notificationsOf(request, await tokenFor("student2"));
  test.skip(mine.length === 0, "student2 has no notifications yet");
  const other = await call(request, await tokenFor("student"), "PATCH", `/api/notifications/${mine[0].publicId}/read`);
  expect(other.status, "marking someone else's notification read").toBeGreaterThanOrEqual(400);
});
