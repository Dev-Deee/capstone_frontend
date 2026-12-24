import { test, expect } from "../support/fixtures";
import { RUN } from "../support/env";
import { ok, throwawayStudent } from "../support/school";

// Sending a cohort's invite code skips anyone who withdrew consent (backend
// A3, #44), and the screen now says how many were skipped and why. The
// code itself is never asserted on or printed.

test("sending an invite code says how many were skipped because they withdrew consent", async ({ as, request, school }) => {
  const withdrawn = await throwawayStudent(request, school);
  await ok(request, withdrawn.accessToken, "POST", "/api/consent/withdraw", { type: "GENERAL" });

  const page = await as("founder", "/dashboard/super-admin/invites?tab=students");
  await page.locator("select").first().selectOption(school.cohort);
  await page.getByRole("button", { name: /^Actions for / }).first().click();
  await page.getByRole("menuitem", { name: "Send to students" }).click();
  await page.getByLabel("Email addresses").fill(`${withdrawn.email}\ninvite-new-${RUN}@cadence.test`);
  await page.getByRole("button", { name: "Send invite" }).click();

  await expect(page.getByText(/— 1 email\. 1 skipped: that person has withdrawn consent, so Cadence doesn't send them invitations\./))
    .toBeVisible();
});

test("when everyone was skipped, it says nothing was sent", async ({ as, request, school }) => {
  const withdrawn = await throwawayStudent(request, school);
  await ok(request, withdrawn.accessToken, "POST", "/api/consent/withdraw", { type: "GENERAL" });

  const page = await as("founder", "/dashboard/super-admin/invites?tab=students");
  await page.locator("select").first().selectOption(school.cohort);
  await page.getByRole("button", { name: /^Actions for / }).first().click();
  await page.getByRole("menuitem", { name: "Send to students" }).click();
  await page.getByLabel("Email addresses").fill(withdrawn.email);
  await page.getByRole("button", { name: "Send invite" }).click();

  await expect(page.getByText("Nothing was sent. 1 skipped: that person has withdrawn consent, so Cadence doesn't send them invitations."))
    .toBeVisible();
});
