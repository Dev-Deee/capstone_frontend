"use client";

import { useEffect, useState } from "react";
import { userApi, attendanceApi, resumptionApi, cohortApi } from "@/lib/api";
import { greeting } from "@/components/PageHeader";
import { MyQuestionsPanel } from "@/components/disputes/Disputes";
import { Banner, Button, Card, Field, Input, PageHeader, Skeleton, Tabs } from "@/components/ds";

type Tab = "class" | "resumption" | "cohort";

// The check-in code box: large and monospaced so it can be checked against the screen at a glance.
const codeInput = "h-12 font-mono text-lg font-semibold tracking-[0.2em] placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal";

export default function StudentDashboard() {
  const [profile, setProfile] = useState<any>(null);
  const [inviteCode, setInviteCode] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const [sessionCode, setSessionCode] = useState("");
  const [resumptionCode, setResumptionCode] = useState("");
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("class");

  useEffect(() => {
    // ?code=XXXX (e.g. from an invite link) opens the Cohort tab with the code filled in.
    const code = new URLSearchParams(window.location.search).get("code");
    if (code) setInviteCode(code.toUpperCase());
    userApi.getMe()
      .then((me) => {
        setProfile(me);
        if (code || !me.cohortPublicId) setTab("cohort");
      })
      .catch((err) => setMessage({ type: "error", text: err.message }))
      .finally(() => setIsLoading(false));
  }, []);

  async function handleJoinCohort(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setIsJoining(true);
    try {
      const cohort = await cohortApi.join(inviteCode.trim());
      setProfile(await userApi.getMe());
      setInviteCode("");
      setMessage({ type: "success", text: `You've joined ${cohort.name}. You can now check in.` });
      setTab("class");
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "Failed to join cohort" });
    } finally {
      setIsJoining(false);
    }
  }

  async function handleMarkClassAttendance(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    try {
      await attendanceApi.mark(sessionCode);
      setMessage({ type: "success", text: "Class attendance marked successfully." });
      setSessionCode("");
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "Failed to mark attendance" });
    }
  }

  async function handleMarkResumption(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    try {
      await resumptionApi.markAttendance(resumptionCode);
      setMessage({ type: "success", text: "Resumption attendance marked successfully." });
      setResumptionCode("");
    } catch (err) {
      setMessage({ type: "error", text: err instanceof Error ? err.message : "Failed to mark resumption" });
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4 p-6" aria-busy="true">
        <p className="sr-only">Loading…</p>
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-80" />
        <Skeleton className="mt-6 h-11 w-full max-w-measure" />
        <Skeleton className="h-40 w-full max-w-measure" />
      </div>
    );
  }

  const inCohort = Boolean(profile?.cohortPublicId);

  return (
    <div className="p-6">
      <PageHeader
        eyebrow={inCohort ? profile.cohortName : "Student"}
        title={profile ? `${greeting()}, ${profile.firstName}.` : "Dashboard"}
        description={inCohort
          ? "Check in for class or daily resumption below."
          : "Join your cohort with the invite code you were sent to get started."}
      />

      <div className="max-w-measure">
        {message && (
          <Banner tone={message.type === "success" ? "success" : "danger"} className="mb-5">{message.text}</Banner>
        )}

        <Tabs
          label="Check in"
          tabs={[
            { id: "class" as Tab, label: "Class Attendance" },
            { id: "resumption" as Tab, label: "Daily Resumption" },
            { id: "cohort" as Tab, label: inCohort ? "My Cohort" : "Join a Cohort" },
          ]}
          value={tab}
          onChange={(id) => { setTab(id); setMessage(null); }}
        >
          {tab !== "cohort" && !inCohort && (
            <Banner
              tone="info"
              action={<Button variant="secondary" size="compact" onClick={() => setTab("cohort")}>Enter your invite code</Button>}
            >
              You need to join a cohort before you can check in.
            </Banner>
          )}

          {tab === "class" && inCohort && (
            <Card title="Mark Class Attendance" description="Enter the code your facilitator is showing for this class.">
              <form onSubmit={handleMarkClassAttendance} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <Field label="Session code" required className="sm:flex-1">
                  <Input
                    type="text" required placeholder="Enter session code" autoComplete="off" spellCheck={false}
                    value={sessionCode} onChange={(e) => setSessionCode(e.target.value)}
                    className={codeInput}
                  />
                </Field>
                <Button type="submit" className="h-12 sm:w-40">Mark Present</Button>
              </form>
            </Card>
          )}

          {tab === "resumption" && inCohort && (
            <Card title="Mark Daily Resumption" description="Check in once a day when you arrive on campus.">
              <form onSubmit={handleMarkResumption} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <Field label="Resumption code" required className="sm:flex-1">
                  <Input
                    type="text" required placeholder="Enter resumption code" autoComplete="off" spellCheck={false}
                    value={resumptionCode} onChange={(e) => setResumptionCode(e.target.value)}
                    className={codeInput}
                  />
                </Field>
                <Button type="submit" className="h-12 sm:w-40">Check In</Button>
              </form>
            </Card>
          )}

          {tab === "cohort" && (
            <Card>
              {inCohort && (
                <div className="mb-5 border-b border-line pb-5">
                  <p className="text-xs font-medium uppercase tracking-[0.14em] text-fg-subtle">Your cohort</p>
                  <p className="mt-1 text-base font-semibold text-fg">{profile.cohortName}</p>
                </div>
              )}
              <h2 className="text-base font-semibold text-fg">Join a cohort</h2>
              <p className="mt-1 text-sm text-fg-muted">
                {inCohort
                  ? "Enter an invite code from your institution. You can only be in one cohort at a time, so if the code is for a different cohort, an admin or super admin will need to move you."
                  : "Enter the invite code your institution sent you by email or text."}
              </p>
              <form onSubmit={handleJoinCohort} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                <Field label="Invite code" required className="sm:flex-1">
                  <Input
                    type="text" required placeholder="e.g. 7K3PQX9A" autoCapitalize="characters" autoComplete="off" spellCheck={false}
                    value={inviteCode} onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    className={codeInput}
                  />
                </Field>
                <Button type="submit" loading={isJoining} className="h-12 sm:w-40">
                  {isJoining ? "Joining…" : "Join"}
                </Button>
              </form>
            </Card>
          )}
        </Tabs>
      </div>

      {inCohort && <MyQuestionsPanel />}
    </div>
  );
}
