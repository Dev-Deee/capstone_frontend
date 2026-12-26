import { test, expect } from "../support/fixtures";
import type { Page } from "@playwright/test";

// Layout width. On wide screens the content must use the space it is given:
// the public pages fill the page container, and the app pages fill the space
// beside the sidebar. Each check measures the span of what's actually drawn
// in <main> (text, controls, bordered boxes; not full-bleed backgrounds) as a
// share of the viewport.

const SHARE = {
  // Public pages: a 1440 px container with 32 px gutters is 1376 px of content
  // (95.6% at 1440, 71.7% at 1920).
  public: { 1440: 0.9, 1920: 0.7 },
  // App pages: up to 1400 px beside a 256 px sidebar, with 24 px gutters.
  app: { 1440: 0.76, 1920: 0.68 },
} as const;
const WIDTHS = [1440, 1920] as const;

async function contentSpan(page: Page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    let left = Infinity, right = -Infinity;
    for (const el of document.querySelectorAll<HTMLElement>("main *")) {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || r.width >= vw * 0.98) continue;
      const s = getComputedStyle(el);
      if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) === 0) continue;
      const drawn =
        [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim() !== "") ||
        /^(INPUT|BUTTON|SELECT|TEXTAREA|IMG|svg|TABLE)$/.test(el.tagName) ||
        parseFloat(s.borderLeftWidth) > 0 || parseFloat(s.borderRightWidth) > 0;
      if (!drawn) continue;
      left = Math.min(left, r.left);
      right = Math.max(right, r.right);
    }
    return { left: Math.round(left), right: Math.round(right), width: Math.round(right - left), vw };
  });
}

async function expectWide(page: Page, kind: keyof typeof SHARE, width: (typeof WIDTHS)[number], what: string) {
  await page.setViewportSize({ width, height: 1000 });
  await page.waitForTimeout(300);
  const s = await contentSpan(page);
  const share = s.width / s.vw;
  expect(share, `${what} at ${width} px: content ${s.width} px (${s.left}–${s.right}) is ${(share * 100).toFixed(1)}% of the viewport`)
    .toBeGreaterThanOrEqual(SHARE[kind][width]);
}

test.describe("layout width", () => {
  for (const width of WIDTHS) {
    test(`the landing page fills the container at ${width} px`, async ({ page }) => {
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectWide(page, "public", width, "landing");
    });

    for (const [who, path] of [
      ["student", "/dashboard/student/learning"],
      ["facilitator", "/dashboard/facilitator"],
      ["admin", "/dashboard/admin"],
      ["founder", "/dashboard/super-admin"],
    ] as const) {
      test(`${who}'s dashboard fills the space beside the menu at ${width} px`, async ({ as }) => {
        const page = await as(who, path);
        await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expectWide(page, "app", width, `${who} ${path}`);
      });
    }
  }
});

test("on a phone, the landing page's institution field keeps its height", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto("/");
  const box = await page.getByLabel("Institution name").first().boundingBox();
  expect(box!.height, "the field collapsed when the form stacks").toBeGreaterThanOrEqual(44);
});

test.describe("theme default", () => {
  test("light when nothing is saved, even if the system is dark", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await page.evaluate(() => localStorage.removeItem("cadence-theme"));
    await page.reload();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  });

  test("dark when dark was chosen", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.setItem("cadence-theme", "dark"));
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  });
});
