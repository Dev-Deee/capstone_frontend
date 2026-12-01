import { test, expect } from "../support/fixtures";
import { call, ok } from "../support/school";

// The installable app (offline page, push switch) and the analytics pages.
// Offline needs the service worker: run the web app with NEXT_PUBLIC_ENABLE_SW=true
// (it's always on in production builds).

test("offline: with the network gone, pages show the offline screen instead of a browser error", async ({ as }) => {
  const page = await as("student", "/dashboard/student");
  const sw = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return false;
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 15_000))]);
    return !!reg;
  });
  test.skip(!sw, "Service worker not running (start the web app with NEXT_PUBLIC_ENABLE_SW=true)");
  await page.reload(); // let the worker control the page
  await page.context().setOffline(true);
  await page.goto("/dashboard/notifications").catch(() => {});
  await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
  await page.context().setOffline(false);
  await page.goto("/dashboard/notifications");
  await expect(page.locator("h1").first()).toHaveText(/Notifications/);
});

test("signed-in pages are never stored for offline use", async ({ as }) => {
  const page = await as("student", "/dashboard/student");
  // Only a page the worker controls goes through its caching, so wait for that
  // and browse a little; otherwise this would pass without testing anything.
  const sw = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return "unsupported";
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 15_000))]);
    return reg ? "ready" : "not running";
  });
  expect(sw, "service worker (start the web app with NEXT_PUBLIC_ENABLE_SW=true)").toBe("ready");
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  for (const path of ["/dashboard/student/assignments", "/dashboard/notifications", "/dashboard/student"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle").catch(() => {});
  }
  await page.waitForTimeout(1000);
  const cached = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      for (const req of await (await caches.open(name)).keys()) urls.push(req.url);
    }
    return urls;
  });
  // The worker really is caching (its offline page is there), so an empty list below means something.
  const own = new URL(page.url()).origin;
  expect(cached).toContain(`${own}/offline.html`);
  // Allowlist: the offline page, icons and app code are the same for everyone.
  // Anything else, including every API response, could hold personal data.
  const isPublic = (u: string) => {
    const { origin, pathname } = new URL(u);
    return origin === own && (pathname === "/offline.html" || /^\/(_next\/static|icons)\//.test(pathname));
  };
  expect(cached.filter((u) => !isPublic(u)), "cached private pages or API responses").toEqual([]);
});

test("the push switch: off by default, turns on with permission, and registers the device", async ({ as, request, tokenFor }) => {
  const page = await as("facilitator", "/dashboard/notifications");
  await page.context().grantPermissions(["notifications"], { origin: "http://localhost:3000" });
  const key = await ok(request, await tokenFor("facilitator"), "GET", "/api/push/public-key");
  test.skip(!key.enabled, "Backend has no VAPID keys, so push is off");
  const toggle = page.getByRole("switch", { name: /Push notifications/ });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  const subscribed = page.waitForResponse((r) => r.url().includes("/api/push/subscriptions") && r.request().method() === "POST",
    { timeout: 30_000 }).catch(() => null);
  await toggle.click();
  const res = await subscribed;
  test.skip(!res, "The browser couldn't create a push subscription (needs Chrome's push service online)");
  expect(res!.status()).toBeLessThan(300);
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
});

test("push subscriptions only accept real push services", async ({ request, tokenFor }) => {
  const t = await tokenFor("student");
  const key = await ok(request, t, "GET", "/api/push/public-key");
  test.skip(!key.enabled, "push is off");
  for (const endpoint of ["http://localhost:8080/api/users", "https://evil.example.com/collect", "javascript:alert(1)"]) {
    const r = await call(request, t, "POST", "/api/push/subscriptions",
      { endpoint, keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" } });
    expect(r.status, `subscription to ${endpoint}`).toBeGreaterThanOrEqual(400);
  }
});

test("analytics pages show this school's numbers to the founder, admin and facilitator", async ({ as, school }) => {
  const p = await as("founder", "/dashboard/super-admin/analytics");
  await expect(p.getByRole("heading", { name: "Analytics" })).toBeVisible();
  await expect(p.getByText(school.cohortName).filter({ visible: true }).first()).toBeVisible();

  const a = await as("admin", "/dashboard/admin/analytics");
  await expect(a.getByRole("heading", { name: "Analytics" })).toBeVisible();

  const f = await as("facilitator", "/dashboard/facilitator/analytics");
  await expect(f.locator("h1").first()).toBeVisible();
  await expect(f.getByText(school.cohortName).filter({ visible: true }).first()).toBeVisible();
});

test("analytics API: students and facilitators can't read institution analytics", async ({ request, school, tokenFor }) => {
  for (const who of ["student", "facilitator"] as const) {
    const r = await call(request, await tokenFor(who), "GET", "/api/admin/analytics?days=30");
    expect(r.status, `${who} reading institution analytics`).toBeGreaterThanOrEqual(400);
  }
  const detail = await call(request, await tokenFor("student2"), "GET", `/api/admin/analytics/students/${school.people.student.publicId}`);
  expect(detail.status, "student reading another student's attendance detail").toBeGreaterThanOrEqual(400);
  const other = await call(request, await tokenFor("facilitator"), "GET", `/api/facilitator/analytics?cohortPublicId=${school.cohort2}&days=30`);
  expect(other.status, "facilitator reading analytics for a cohort they don't teach").toBeGreaterThanOrEqual(400);
});
