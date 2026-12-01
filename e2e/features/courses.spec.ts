import { test, expect } from "../support/fixtures";
import { RUN } from "../support/env";
import { call, ok } from "../support/school";

// Courses: a facilitator builds one (sections, links), publishes it to a cohort,
// students in that cohort see it and others don't; unpublishing hides it again.
test.describe.configure({ mode: "serial" });

const courseTitle = `Maths Course ${RUN}`;
let courseId = "";

test("facilitator builds a course with a section and a Drive link, then publishes it", async ({ as, school }) => {
  const f = await as("facilitator", "/dashboard/facilitator/courses");
  await f.getByRole("button", { name: "New course" }).click();
  await f.getByPlaceholder("e.g. Backend Engineering, Week by Week").fill(courseTitle);
  await f.getByPlaceholder("What students will find here").fill("Everything for the maths term.");
  await f.locator("select").filter({ hasText: "Select subject…" }).selectOption({ label: school.subjectName });
  // Only owners/admins choose "every student"; facilitators pick from their own cohorts.
  const chosen = f.getByRole("button", { name: "Chosen cohorts" });
  if (await chosen.count()) await chosen.click();
  await f.locator("label").filter({ hasText: school.cohortName }).click();
  await f.getByRole("button", { name: "Create course" }).click();
  await f.waitForURL(/\/dashboard\/facilitator\/courses\/.+/);
  courseId = f.url().split("/").pop()!.split("?")[0];

  await f.getByPlaceholder(/First section/).fill("Week 1: Fractions");
  await f.getByRole("button", { name: "Add section" }).click();
  await expect(f.getByRole("heading", { name: "Week 1: Fractions" })).toBeVisible();

  await f.getByRole("button", { name: "+ Add material" }).click();
  await f.getByRole("button", { name: "Add a link" }).click();
  await f.getByPlaceholder("https://drive.google.com/…").fill("https://drive.google.com/file/d/e2e-example/view");
  await f.locator("label", { hasText: /^Title/ }).locator("input").fill("Fractions worksheet");
  await f.getByPlaceholder("e.g. Read before Tuesday's class").fill("Do questions 1-10");
  await f.getByRole("button", { name: "Add to section" }).click();
  await expect(f.getByText("Material added")).toBeVisible();
  await expect(f.getByText("Fractions worksheet")).toBeVisible();

  await f.getByRole("button", { name: "Publish now" }).click();
  await expect(f.getByRole("button", { name: "Unpublish" })).toBeVisible();
});

test("a student in the cohort sees the course and its material", async ({ as }) => {
  const s = await as("student", "/dashboard/student/learning?tab=materials");
  await expect(s.getByText(courseTitle).first()).toBeVisible();
  await expect(s.getByText("Week 1: Fractions").first()).toBeVisible();
  const link = s.getByRole("link", { name: /Fractions worksheet/ });
  await expect(link).toHaveAttribute("href", "https://drive.google.com/file/d/e2e-example/view");
  await expect(link).toHaveAttribute("rel", /noopener/);
});

test("people outside the course's cohorts don't see it", async ({ request, school, tokenFor }) => {
  // facilitator2 teaches Beta only; a Beta course must not reach Alpha students.
  const t2 = await tokenFor("facilitator2");
  const beta = await ok(request, t2, "POST", "/api/courses", {
    title: `Beta only ${RUN}`, subjectPublicId: school.subject, allStudents: false, cohortPublicIds: [school.cohort2],
  });
  await ok(request, t2, "POST", `/api/courses/${beta.publicId}/publish`);
  const mine = await ok<any[]>(request, await tokenFor("student"), "GET", "/api/courses/mine");
  expect(mine.map((c) => c.title)).not.toContain(`Beta only ${RUN}`);
  const direct = await call(request, await tokenFor("student"), "GET", `/api/courses/${beta.publicId}`);
  expect(direct.status, "Alpha student opening a Beta course").toBeGreaterThanOrEqual(400);
});

test("only the course's owners can change it, and only web links are accepted", async ({ request, tokenFor }) => {
  const outsider = await tokenFor("facilitator2");
  const edit = await call(request, outsider, "PUT", `/api/courses/${courseId}`,
    { title: "Taken over", allStudents: true, cohortPublicIds: [] });
  expect(edit.status, "another facilitator editing this course").toBeGreaterThanOrEqual(400);
  expect((await call(request, await tokenFor("student"), "DELETE", `/api/courses/${courseId}`)).status, "student deleting")
    .toBeGreaterThanOrEqual(400);

  const t = await tokenFor("facilitator");
  const course = await ok(request, t, "GET", `/api/courses/${courseId}`);
  const section = course.sections[0].publicId;
  for (const url of ["javascript:alert(1)", "data:text/html,hi", "not a link"]) {
    const r = await call(request, t, "POST", `/api/course-sections/${section}/links`, { title: "Bad", url });
    expect(r.status, `material link ${url}`).toBeGreaterThanOrEqual(400);
    expect(r.status).toBeLessThan(500);
  }
});

test("unpublishing hides the course from students again", async ({ as, request, tokenFor }) => {
  const f = await as("facilitator", `/dashboard/facilitator/courses/${courseId}`);
  await f.getByRole("button", { name: "Unpublish" }).click();
  await expect(f.getByRole("button", { name: "Publish now" })).toBeVisible();
  const mine = await ok<any[]>(request, await tokenFor("student"), "GET", "/api/courses/mine");
  expect(mine.map((c) => c.title)).not.toContain(courseTitle);
});

test("the founder and admin can see courses across the school", async ({ as }) => {
  const p = await as("founder", "/dashboard/super-admin/courses");
  await expect(p.getByText(courseTitle).first()).toBeVisible();
});
