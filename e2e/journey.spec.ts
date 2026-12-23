import { test, expect, type Browser, type Page } from "@playwright/test";
import { api, expectNoCrashScreen, tokenOf, watchForCrashes, signIn } from "./support/app";
import { PASSWORD, RUN, phone, platformAdmin } from "./support/env";
import { linkFor, mark } from "./support/mailbox";

// One school's life, start to finish, with three people in three separate
// browsers: the founder (super admin), a facilitator and a student. Each step
// builds on the one before, so the steps run in order and stop at the first
// failure.
test.describe.configure({ mode: "serial" });

const school = `E2E Academy ${RUN}`;
const founder = { first: "Ada", last: "Founder", email: `founder-${RUN}@cadence.test` };
const facilitator = { first: "Tunde", last: "Teacher", email: `facilitator-${RUN}@cadence.test` };
const student = { first: "Amara", last: "Student", email: `student-${RUN}@cadence.test` };
const cohortName = `Cohort ${RUN}`;
const subjectName = `Subject ${RUN}`;

let founderPage: Page, facilitatorPage: Page, studentPage: Page;
const crashes: string[] = [];
const ids: Record<string, string> = {};

async function newPerson(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", (e) => crashes.push(`${page.url()}: ${e.message}`));
  return page;
}

test.beforeAll(async ({ browser }) => {
  founderPage = await newPerson(browser);
  facilitatorPage = await newPerson(browser);
  studentPage = await newPerson(browser);
});

test.afterAll(async () => {
  await founderPage?.context().close();
  await facilitatorPage?.context().close();
  await studentPage?.context().close();
});

test.afterEach(() => {
  expect(crashes, "uncaught errors in the page").toEqual([]);
});

test("founder signs up a new institution", async () => {
  const page = founderPage;
  await page.goto("/signup");
  await page.locator("#inst-name").fill(school);
  await expect(page.getByText("✓ Available")).toBeVisible();
  await page.locator("#first").fill(founder.first);
  await page.locator("#last").fill(founder.last);
  await page.locator("#email").fill(founder.email);
  await page.locator("#phone").fill(phone());
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /create institution/i }).click();
  await page.waitForURL(/\/dashboard\/super-admin/);
  await expect(page.getByText(school).first()).toBeVisible();
  await expectNoCrashScreen(page);
});

test("the same institution name can't be taken twice", async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto("/signup");
  await page.locator("#inst-name").fill(school);
  await expect(page.getByText(/taken|not available|already/i).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /create institution/i })).toBeDisabled();
  await page.close();
});

test("founder creates a cohort and a subject", async () => {
  const page = founderPage;
  await page.goto("/dashboard/super-admin/cohorts?tab=cohorts");
  await page.getByRole("button", { name: /cohort/i }).first().click();
  await page.getByRole("textbox", { name: "Cohort name", exact: true }).fill(cohortName);
  const today = new Date();
  const later = new Date(today.getTime() + 90 * 864e5);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const dates = page.locator('input[type="date"]');
  await dates.nth(0).fill(iso(today));
  await dates.nth(1).fill(iso(later));
  await page.getByRole("button", { name: "Create Cohort" }).click();
  await expect(page.getByText(cohortName).first()).toBeVisible();

  await page.goto("/dashboard/super-admin/cohorts?tab=subjects");
  await page.getByRole("button", { name: /subject/i }).first().click();
  await page.getByRole("textbox", { name: "Subject name", exact: true }).fill(subjectName);
  await page.getByRole("button", { name: "Create Subject" }).click();
  await expect(page.getByText(subjectName).first()).toBeVisible();

  const token = await tokenOf(page);
  const cohorts = await api<any[]>(page.request, token, "GET", "/api/cohorts");
  const subjects = await api<any[]>(page.request, token, "GET", "/api/subjects");
  ids.cohort = cohorts.find((c) => c.name === cohortName).publicId;
  ids.subject = subjects.find((s) => s.name === subjectName).publicId;
});

test("founder invites a facilitator, who accepts from the email link", async () => {
  const page = founderPage;
  const since = mark();
  await page.goto("/dashboard/super-admin/invites?tab=staff");
  await page.getByPlaceholder("First name").fill(facilitator.first);
  await page.getByPlaceholder("Last name").fill(facilitator.last);
  await page.getByPlaceholder("Email").fill(facilitator.email);
  await page.getByPlaceholder(/Phone number/).fill(phone());
  await page.locator("select").first().selectOption("FACILITATOR");
  await page.getByRole("button", { name: "Send Invite" }).click();
  await expect(page.getByText(/sent|invited/i).first()).toBeVisible();

  const link = await linkFor(facilitator.email, "/accept-invite", since);
  const f = facilitatorPage;
  await f.goto(new URL(link).pathname + new URL(link).search);
  await expect(f.getByText(school).first()).toBeVisible();
  await f.locator("#pw").fill(PASSWORD);
  await f.getByRole("checkbox", { name: /I consent to Cadence/ }).check();
  await f.getByRole("button", { name: /create account and join/i }).click();
  await f.waitForURL(/\/dashboard\/facilitator/);
  await expectNoCrashScreen(f);

  const me = await api(f.request, await tokenOf(f), "GET", "/api/users/me");
  ids.facilitator = me.publicId;
  // Teaching assignment is set up directly; it isn't what this journey checks.
  await api(page.request, await tokenOf(page), "POST", "/api/facilitator-cohorts", {
    facilitatorPublicId: ids.facilitator, cohortPublicId: ids.cohort, subjectPublicId: ids.subject,
  });
});

test("a student registers with the cohort invite code", async () => {
  const code = await api(founderPage.request, await tokenOf(founderPage), "POST", "/api/cohorts/invite-codes", {
    cohortPublicId: ids.cohort,
  });
  const page = studentPage;
  await page.goto(`/register?code=${encodeURIComponent(code.code)}`);
  await page.getByPlaceholder("Amara", { exact: true }).fill(student.first);
  await page.getByPlaceholder("Okafor", { exact: true }).fill(student.last);
  await page.getByPlaceholder(/amara.okafor@example.com/).fill(student.email);
  await page.getByPlaceholder(/08012345678/).fill(phone());
  await page.locator('input[type="password"]').first().fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(/\/dashboard\/student/);
  await expectNoCrashScreen(page);
});

test("student messages the facilitator; hostile text is shown as plain text", async () => {
  const hostile = `Hello <img src=x onerror="window.__xss=1"> <script>window.__xss=1</script> ${RUN}`;
  const s = studentPage;
  await s.goto("/dashboard/messages");
  await s.getByRole("button", { name: "New message" }).click();
  await s.getByLabel("Search by name").fill(facilitator.first);
  await s.getByRole("button", { name: new RegExp(`${facilitator.first} ${facilitator.last}`) }).click();
  await s.getByLabel("Message", { exact: true }).fill(hostile);
  await s.getByRole("button", { name: "Send" }).click();
  await expect(s.getByText(hostile).first()).toBeVisible();

  const f = facilitatorPage;
  await f.goto("/dashboard/messages");
  await f.getByRole("button", { name: new RegExp(student.first) }).first().click();
  await expect(f.getByText(hostile).first()).toBeVisible();
  expect(await f.evaluate(() => (window as any).__xss)).toBeUndefined();
  await f.getByLabel("Message", { exact: true }).fill(`Got it ${RUN}`);
  await f.getByRole("button", { name: "Send" }).click();

  await s.reload();
  await expect(s.getByText(`Got it ${RUN}`).first()).toBeVisible({ timeout: 20_000 });
});

test("a 4,000-character message and an empty one are handled", async () => {
  const s = studentPage;
  await s.goto("/dashboard/messages");
  await s.getByRole("button", { name: new RegExp(facilitator.first) }).first().click();
  await s.getByLabel("Message", { exact: true }).fill("   ");
  await expect(s.getByRole("button", { name: "Send" })).toBeDisabled();
  const long = "x".repeat(4000);
  await s.getByLabel("Message", { exact: true }).fill(long);
  await s.getByRole("button", { name: "Send" }).click();
  // Either it's sent, or a clear limit message appears; never a crash.
  await expect(s.getByText(/x{100}/).or(s.getByText(/too long|at most|limit/i)).first()).toBeVisible();
  await expectNoCrashScreen(s);
});

test("facilitator posts an announcement and the student is notified", async () => {
  const f = facilitatorPage;
  const title = `Class moves online ${RUN}`;
  await f.goto("/dashboard/messages?tab=announcements");
  await f.getByPlaceholder(/Friday's class moves online/).fill(title);
  await f.getByPlaceholder("What students need to know").fill("Join from home this Friday.");
  await f.getByText(cohortName).first().click();
  await f.getByRole("button", { name: "Post announcement" }).click();
  await expect(f.getByText(/Posted\./)).toBeVisible();

  const s = studentPage;
  await s.goto("/dashboard/messages?tab=announcements");
  await expect(s.getByText(title)).toBeVisible();
  await s.goto("/dashboard/notifications");
  await expect(s.getByText(new RegExp(`Announcement: ${title}`))).toBeVisible();
});

test("student hands in an assignment; the founder sees it waiting for review", async () => {
  const f = facilitatorPage;
  const title = `Essay ${RUN}`;
  const deadline = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 19);
  const a = await api(f.request, await tokenOf(f), "POST", "/api/assignments", {
    cohortPublicId: ids.cohort, subjectPublicId: ids.subject, title,
    description: "Write 300 words.", deadline, maxResubmissions: 1,
  });
  await api(f.request, await tokenOf(f), "PATCH", `/api/assignments/${a.publicId}/publish`);

  const s = studentPage;
  await s.goto("/dashboard/student/learning?tab=assignments");
  await expect(s.getByText(title).first()).toBeVisible();
  await s.getByRole("button", { name: "Hand in", exact: true }).click();
  await s.getByPlaceholder("https://…").fill("https://example.com/my-essay");
  await s.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(s.getByRole("button", { name: "Hand in", exact: true })).toHaveCount(0);
  await expect(s.getByText(/submitted|handed in|waiting for review/i).first()).toBeVisible();

  const p = founderPage;
  await p.goto("/dashboard/super-admin/assignments");
  await expect(p.getByText(title).first()).toBeVisible();
  await expectNoCrashScreen(p);
});

test("every page each person can reach opens without crashing", async () => {
  test.setTimeout(240_000);
  // Redirect-only stubs (old links) are left out; their targets are listed.
  const routes: Record<string, string[]> = {
    founder: ["/dashboard/super-admin", "/dashboard/super-admin/users", "/dashboard/super-admin/cohorts",
      "/dashboard/super-admin/cohorts?tab=facilitators", "/dashboard/super-admin/invites",
      "/dashboard/super-admin/invites?tab=staff", "/dashboard/super-admin/analytics",
      "/dashboard/super-admin/assignments", "/dashboard/super-admin/courses", "/dashboard/super-admin/institution",
      "/dashboard/messages", "/dashboard/messages?tab=announcements", "/dashboard/notifications"],
    facilitator: ["/dashboard/facilitator", "/dashboard/facilitator/classes",
      "/dashboard/facilitator/classes?tab=attendance", "/dashboard/facilitator/analytics",
      "/dashboard/facilitator/courses", "/dashboard/facilitator/profile", "/dashboard/messages",
      "/dashboard/notifications"],
    student: ["/dashboard/student", "/dashboard/student/learning", "/dashboard/student/learning?tab=assignments",
      "/dashboard/student/learning?tab=materials", "/dashboard/student/profile", "/dashboard/messages",
      "/dashboard/notifications"],
  };
  const pages: Record<string, Page> = { founder: founderPage, facilitator: facilitatorPage, student: studentPage };
  for (const [who, list] of Object.entries(routes)) {
    const page = pages[who];
    for (const path of list) {
      await page.goto(path);
      await expect(page.locator("h1").first(), `${who} on ${path}: page heading`).toBeVisible();
      await expect(page, `${who} on ${path}`).toHaveURL(/\/dashboard/);
      await expectNoCrashScreen(page);
    }
  }
});

test("platform admin signs in and opens the account page", async ({ browser }) => {
  const admin = platformAdmin();
  test.skip(!admin, "No platform admin credentials (PLATFORM_ADMIN_* in the backend env)");
  const page = await browser.newPage();
  const errors = watchForCrashes(page);
  await signIn(page, admin!.email, admin!.password);
  await page.goto("/dashboard/platform");
  await expect(page.getByText(school).first()).toBeVisible();
  await page.getByRole("link", { name: /account & password/i }).click();
  await page.waitForURL(/\/dashboard\/platform\/account/);
  await expectNoCrashScreen(page);
  expect(errors).toEqual([]);
  await page.close();
});

test("the backend refuses a student's admin requests", async () => {
  const s = studentPage;
  const token = await tokenOf(s);
  const api = process.env.E2E_API_URL ?? "http://localhost:8080";
  for (const [method, path] of [["GET", "/api/users"], ["GET", "/api/admin/analytics?days=7"],
      ["GET", "/api/assignments/review-overview"], ["GET", "/api/admin-roles"], ["POST", "/api/cohorts"],
      ["GET", "/api/platform/institutions"]] as const) {
    const res = await s.request.fetch(`${api}${path}`, {
      method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      // A well-formed body, so a 400 for bad input can't hide a missing permission check.
      data: method === "POST" ? JSON.stringify({ name: `Sneaky ${RUN}`, startDate: "2027-01-01", endDate: "2027-06-01" }) : undefined,
    });
    expect([401, 403], `student ${method} ${path} → ${res.status()}`).toContain(res.status());
  }
});

// Known gap: the web app has no per-role page guard, so a student who types an
// admin URL sees that page's layout (the backend still refuses the data).
test("a student who types an admin URL is turned away", async () => {
  const s = studentPage;
  for (const path of ["/dashboard/super-admin", "/dashboard/super-admin/users", "/dashboard/platform", "/dashboard/facilitator"]) {
    await s.goto(path);
    await s.locator("h1").first().waitFor();
    await expect(s, `student on ${path}`).not.toHaveURL(new RegExp(`${path}$`));
  }
});
