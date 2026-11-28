import fs from "node:fs";
import { test as setup } from "@playwright/test";
import { PASSWORD, RUN, phone } from "./support/env";
import { mark } from "./support/mailbox";
import { SCHOOL_FILE, inviteAndAccept, ok, registerStudent, verifyEmail, type School } from "./support/school";

// Builds one fully staffed school through the API for the feature specs:
// founder (super admin), a cohort-scoped admin, two facilitators, two students
// in one cohort, a second empty cohort, a subject and an admin role.
setup("create a staffed school", async ({ request }) => {
  setup.setTimeout(120_000);
  const name = `Feature School ${RUN}`;
  const handle = `feature-school-${RUN}`;
  const people = {
    founder: { first: "Folake", last: "Founder", email: `f-founder-${RUN}@cadence.test` },
    admin: { first: "Adebayo", last: "Admin", email: `f-admin-${RUN}@cadence.test` },
    facilitator: { first: "Funmi", last: "Facil", email: `f-facil-${RUN}@cadence.test` },
    facilitator2: { first: "Femi", last: "Second", email: `f-facil2-${RUN}@cadence.test` },
    student: { first: "Sade", last: "Student", email: `f-student-${RUN}@cadence.test` },
    student2: { first: "Segun", last: "Learner", email: `f-student2-${RUN}@cadence.test` },
  };

  const since = mark();
  const founderAuth = await ok(request, null, "POST", "/api/institutions/signup", {
    institutionName: name, handle, firstName: people.founder.first, lastName: people.founder.last,
    email: people.founder.email, phoneNumber: phone(), password: PASSWORD, consentGiven: true,
  });
  await verifyEmail(request, people.founder.email, since);
  const t = founderAuth.accessToken;

  const today = new Date().toISOString().slice(0, 10);
  const later = new Date(Date.now() + 120 * 864e5).toISOString().slice(0, 10);
  const cohortName = `Alpha ${RUN}`, cohort2Name = `Beta ${RUN}`, subjectName = `Maths ${RUN}`;
  const cohort = await ok(request, t, "POST", "/api/cohorts", { name: cohortName, startDate: today, endDate: later });
  const cohort2 = await ok(request, t, "POST", "/api/cohorts", { name: cohort2Name, startDate: today, endDate: later });
  const subject = await ok(request, t, "POST", "/api/subjects", { name: subjectName, description: "Numbers" });

  const role = await ok(request, t, "POST", "/api/admin-roles", {
    name: `Cohort lead ${RUN}`, description: "Runs one cohort",
    permissions: ["MANAGE_COHORTS", "MANAGE_INVITE_CODES", "MANAGE_RESUMPTION_CODES", "MANAGE_ENROLLMENTS",
      "MANAGE_USERS", "VIEW_INSTITUTION_ANALYTICS", "MANAGE_ASSIGNMENTS"],
  });

  const ids: Record<string, string> = { founder: founderAuth.userPublicId };
  ids.facilitator = await inviteAndAccept(request, t, people.facilitator, { targetRole: "FACILITATOR" });
  ids.facilitator2 = await inviteAndAccept(request, t, people.facilitator2, { targetRole: "FACILITATOR" });
  ids.admin = await inviteAndAccept(request, t, people.admin, {
    targetRole: "ADMIN", adminRolePublicId: role.publicId, cohortPublicId: cohort.publicId,
  });
  await ok(request, t, "POST", "/api/facilitator-cohorts", {
    facilitatorPublicId: ids.facilitator, cohortPublicId: cohort.publicId, subjectPublicId: subject.publicId,
  });

  await ok(request, t, "POST", "/api/facilitator-cohorts", {
    facilitatorPublicId: ids.facilitator2, cohortPublicId: cohort2.publicId, subjectPublicId: subject.publicId,
  });

  const code = await ok(request, t, "POST", "/api/cohorts/invite-codes", { cohortPublicId: cohort.publicId });
  ids.student = await registerStudent(request, code.code, people.student);
  ids.student2 = await registerStudent(request, code.code, people.student2);

  const school: School = {
    run: RUN, name, handle, institutionPublicId: founderAuth.institutionPublicId, password: PASSWORD,
    people: Object.fromEntries(Object.entries(people).map(([k, v]) => [k, { ...v, publicId: ids[k] }])) as School["people"],
    cohort: cohort.publicId, cohortName, cohort2: cohort2.publicId, cohort2Name,
    subject: subject.publicId, subjectName, adminRole: role.publicId, inviteCode: code.code,
  };
  fs.writeFileSync(SCHOOL_FILE, JSON.stringify(school, null, 2));
});
