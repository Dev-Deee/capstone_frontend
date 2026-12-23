import { test as base, expect, type Page } from "@playwright/test";
import { loadSchool, login, type Role, type School } from "./school";

// `school`: the shared school from school.setup.ts.
// `as(role)`: a fresh browser (own context) already signed in as that person.
// `tokenFor(role)`: an API token for setup steps that aren't under test.
// Every page opened through `as` fails the test on an uncaught page error.
type Fixtures = {
  school: School;
  as: (who: Role | { email: string }, path?: string) => Promise<Page>;
  tokenFor: (role: Role) => Promise<string>;
};

export const test = base.extend<Fixtures>({
  school: async ({}, use) => { await use(loadSchool()); },

  tokenFor: async ({ request, school }, use) => {
    const cache = new Map<Role, string>();
    await use(async (role) => {
      if (!cache.has(role)) cache.set(role, (await login(request, school.people[role].email)).accessToken);
      return cache.get(role)!;
    });
  },

  as: async ({ browser, request, school }, use) => {
    const opened: { page: Page; errors: string[] }[] = [];
    await use(async (who, path = "/dashboard") => {
      const role = typeof who === "string" ? who : who.email;
      const auth = await login(request, typeof who === "string" ? school.people[who].email : who.email);
      const context = await browser.newContext();
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(`${role} @ ${page.url()}: ${e.message}`));
      // Put the session where the web app keeps it, then open the page.
      await page.goto("/login");
      // The service worker can reload the page as it takes control, so retry
      // if the page navigates while the session is being written.
      for (let attempt = 0; ; attempt++) {
        try {
          await page.evaluate(([a, r]) => {
            localStorage.setItem("cadence_access_token", a);
            localStorage.setItem("cadence_refresh_token", r);
          }, [auth.accessToken, auth.refreshToken]);
          break;
        } catch (e) {
          if (attempt >= 4) throw e;
          await page.waitForLoadState("load");
        }
      }
      await page.goto(path);
      opened.push({ page, errors });
      return page;
    });
    const errors = opened.flatMap((o) => o.errors);
    for (const o of opened) await o.page.context().close();
    expect(errors, "uncaught errors in the page").toEqual([]);
  },
});

export { expect };
