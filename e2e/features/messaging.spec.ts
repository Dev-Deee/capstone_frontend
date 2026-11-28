import { test, expect } from "../support/fixtures";
import { RUN } from "../support/env";
import { call, ok } from "../support/school";

// Who may message whom, and announcements. (The two-way conversation and
// hostile-text checks are in journey.spec.ts.)
// Rules: staff ↔ staff; student ↔ admin/super admin; student ↔ a facilitator
// actively teaching one of their cohorts. Students never message students.

test("the 'New message' picker offers exactly the people a student may message", async ({ as, request, school, tokenFor }) => {
  const s = await as("student", "/dashboard/messages");
  await s.getByRole("button", { name: "New message" }).click();
  const dialog = s.getByRole("dialog", { name: "New message" });
  const name = (r: keyof typeof school.people) => `${school.people[r].first} ${school.people[r].last}`;
  await expect(dialog.getByText(name("facilitator"))).toBeVisible();
  await expect(dialog.getByText(name("founder"))).toBeVisible();
  await expect(dialog.getByText(name("facilitator2")), "facilitator who doesn't teach them").toHaveCount(0);
  await expect(dialog.getByText(name("student2")), "another student").toHaveCount(0);

  // And the API agrees, whatever the picker shows.
  const t = await tokenFor("student");
  for (const who of ["student2", "facilitator2"] as const) {
    const r = await call(request, t, "POST", "/api/conversations", { userPublicId: school.people[who].publicId });
    expect(r.status, `student starting a conversation with ${who}`).toBeGreaterThanOrEqual(400);
  }
});

test("nobody can read or post in a conversation they're not part of", async ({ request, school, tokenFor }) => {
  const f = await tokenFor("facilitator");
  const convo = await ok(request, f, "POST", "/api/conversations", { userPublicId: school.people.student.publicId });
  await ok(request, f, "POST", `/api/conversations/${convo.publicId}/messages`, { body: `Private ${RUN}` });
  for (const who of ["student2", "facilitator2", "admin"] as const) {
    const t = await tokenFor(who);
    const read = await call(request, t, "GET", `/api/conversations/${convo.publicId}/messages?size=30`);
    expect(read.status === 200 && JSON.stringify(read.body).includes(`Private ${RUN}`), `${who} reading`).toBeFalsy();
    const post = await call(request, t, "POST", `/api/conversations/${convo.publicId}/messages`, { body: "intrusion" });
    expect(post.status, `${who} posting`).toBeGreaterThanOrEqual(400);
  }
});

test("messages: empty, whitespace and oversized bodies are refused cleanly", async ({ request, school, tokenFor }) => {
  const f = await tokenFor("facilitator");
  const convo = await ok(request, f, "POST", "/api/conversations", { userPublicId: school.people.student.publicId });
  for (const body of ["", "    ", "x".repeat(20_000)]) {
    const r = await call(request, f, "POST", `/api/conversations/${convo.publicId}/messages`, { body });
    expect(r.status, `body of ${body.length} chars`).toBeGreaterThanOrEqual(400);
    expect(r.status).toBeLessThan(500);
  }
});

test("announcements: students can't post; staff only to cohorts they cover; authors can delete", async ({ as, request, school, tokenFor }) => {
  const student = await call(request, await tokenFor("student"), "POST", "/api/announcements",
    { title: "Fake", body: "From a student", cohortPublicIds: [school.cohort] });
  expect(student.status, "student posting an announcement").toBeGreaterThanOrEqual(400);
  const outside = await call(request, await tokenFor("facilitator"), "POST", "/api/announcements",
    { title: "Wrong cohort", body: "Beta isn't mine", cohortPublicIds: [school.cohort2] });
  expect(outside.status, "facilitator posting to a cohort they don't teach").toBeGreaterThanOrEqual(400);

  const title = `Delete me ${RUN}`;
  await ok(request, await tokenFor("facilitator"), "POST", "/api/announcements",
    { title, body: "Temporary", cohortPublicIds: [school.cohort] });
  const f = await as("facilitator", "/dashboard/messages?tab=announcements");
  // The nearest block around the title that has its own Delete button.
  const card = f.getByText(title).locator('xpath=ancestor::*[.//button[normalize-space()="Delete"]][1]');
  f.once("dialog", (d) => d.accept()); // "Delete …? Students will no longer see it."
  await card.getByRole("button", { name: "Delete" }).click();
  await expect(f.getByText(title)).toHaveCount(0);
  const feed = await ok(request, await tokenFor("student"), "GET", "/api/announcements/mine?page=0&size=50");
  expect(feed.items.map((a: any) => a.title)).not.toContain(title);
});

test("the sidebar shows unread messages and clears once read", async ({ as, request, school, tokenFor }) => {
  const f = await tokenFor("founder");
  const convo = await ok(request, f, "POST", "/api/conversations", { userPublicId: school.people.student2.publicId });
  await ok(request, f, "POST", `/api/conversations/${convo.publicId}/messages`, { body: `Sidebar ping ${RUN}` });
  const s = await as("student2", "/dashboard/student");
  const nav = s.getByRole("link", { name: /Messages/ });
  await expect(nav).toContainText(/\d/);
  await nav.click();
  await s.getByRole("button", { name: new RegExp(school.people.founder.first) }).first().click();
  await expect(s.getByText(`Sidebar ping ${RUN}`).first()).toBeVisible();
  await expect.poll(async () => (await ok(request, await tokenFor("student2"), "GET", `/api/conversations/${convo.publicId}`)).unreadCount)
    .toBe(0);
});
