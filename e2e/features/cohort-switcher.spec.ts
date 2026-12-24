import { test, expect } from "../support/fixtures";
import { ok, throwawayStudent } from "../support/school";

// A student in two cohorts (backend item 4b) sees everything by default and
// can narrow My Learning to one cohort. The choice stays when the tab changes.
// A student in one cohort sees no switcher.

test("a student in two cohorts can show one cohort's classes, and the choice survives tab changes", async ({ as, request, school, tokenFor }) => {
  const student = await throwawayStudent(request, school); // joins Alpha
  await ok(request, await tokenFor("founder"), "POST", `/api/cohorts/${school.cohort2}/enrollments`, { studentPublicId: student.publicId });

  // One Beta class, which the student attends.
  const f2 = await tokenFor("facilitator2");
  const s = await ok(request, f2, "POST", "/api/sessions",
    { cohortPublicId: school.cohort2, subjectPublicId: school.subject, expiryMinutes: 10 });
  const { code } = await ok(request, f2, "GET", `/api/sessions/${s.publicId}/current-code`);
  await ok(request, student.accessToken, "POST", "/api/attendance", { sessionCode: code });
  await ok(request, f2, "PATCH", `/api/sessions/${s.publicId}/close`);

  const page = await as({ email: student.email }, "/dashboard/student/learning?tab=attendance");
  const cohort = page.getByLabel("Cohort");
  await expect(cohort).toBeVisible();
  await expect(cohort.locator("option")).toHaveText(["All my cohorts", school.cohortName, school.cohort2Name]);

  await page.getByRole("tab", { name: /Class Attendance/ }).click();
  const presentRows = page.locator("tbody tr").filter({ hasText: "Present" });
  await expect(presentRows).toHaveCount(1);

  await cohort.selectOption({ label: school.cohortName });
  await expect(page).toHaveURL(new RegExp(`cohort=${school.cohort}`));
  await page.getByRole("tab", { name: /Class Attendance/ }).click();
  await expect(presentRows).toHaveCount(0);

  await cohort.selectOption({ label: school.cohort2Name });
  await page.getByRole("tab", { name: /Class Attendance/ }).click();
  await expect(presentRows).toHaveCount(1);

  // Another tab keeps the choice; "All my cohorts" clears it.
  await page.getByRole("tab", { name: "Assignments", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`tab=assignments&cohort=${school.cohort2}`));
  await expect(cohort).toHaveValue(school.cohort2);
  await cohort.selectOption({ label: "All my cohorts" });
  await expect(page).not.toHaveURL(/cohort=/);
});

test("a student in one cohort sees no cohort switcher", async ({ as, request, school }) => {
  const student = await throwawayStudent(request, school);
  const page = await as({ email: student.email }, "/dashboard/student/learning?tab=attendance");
  await expect(page.getByRole("tab", { name: /Class Attendance/ })).toBeVisible();
  await expect(page.getByLabel("Cohort")).toHaveCount(0);
});
