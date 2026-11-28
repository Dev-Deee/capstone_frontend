import { test, expect } from "./support/fixtures";

// Phone-sized checks (runs in the "mobile" project, Pixel 7): the menu, the
// main pages without sideways scrolling, and messages' list → thread → back.
test.skip(({ isMobile }) => !isMobile, "phone-only checks");

const noSidewaysScroll = async (page: import("@playwright/test").Page, label: string) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${label}: horizontal overflow in px`).toBeLessThanOrEqual(1);
};

test("the menu opens and closes, and navigates", async ({ as }) => {
  const page = await as("student", "/dashboard/student");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: /My Learning/ }).click();
  await expect(page).toHaveURL(/\/dashboard\/student\/learning/);
  // The drawer slides off-screen rather than unmounting.
  await expect(page.getByRole("button", { name: "Close menu" })).not.toBeInViewport();
});

for (const [role, paths] of Object.entries({
  student: ["/dashboard/student", "/dashboard/student/learning?tab=assignments", "/dashboard/messages", "/dashboard/notifications", "/dashboard/student/profile"],
  facilitator: ["/dashboard/facilitator", "/dashboard/facilitator/classes?tab=assignments", "/dashboard/facilitator/courses"],
  founder: ["/dashboard/super-admin", "/dashboard/super-admin/users", "/dashboard/super-admin/assignments", "/dashboard/super-admin/analytics"],
}) as [("student" | "facilitator" | "founder"), string[]][]) {
  test(`${role}'s main pages fit a phone screen`, async ({ as }) => {
    const page = await as(role, paths[0]);
    for (const path of paths) {
      await page.goto(path);
      await expect(page.locator("h1").first()).toBeVisible();
      await noSidewaysScroll(page, `${role} ${path}`);
    }
  });
}

test("messages on a phone: list, open a thread, back to the list", async ({ as, school }) => {
  const page = await as("facilitator", "/dashboard/messages");
  await page.getByRole("button", { name: "New message" }).click();
  await page.getByRole("dialog", { name: "New message" })
    .getByRole("button", { name: new RegExp(school.people.student.first) }).click();
  await expect(page.getByLabel("Message", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back to conversations" }).click();
  await expect(page.getByRole("heading", { name: "Conversations" })).toBeVisible();
});
