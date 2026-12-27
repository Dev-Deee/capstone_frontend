"use client";

import { useEffect, useState } from "react";
import { studentAttendanceApi } from "@/lib/api";
import StatusBadge from "@/components/AttendanceStatusBadge";
import { useCohortParam } from "@/components/student/CohortSwitcher";
import { AskAboutThis, useMyQuestions, withinWindow } from "@/components/disputes/Disputes";
import { Banner, Cell, DataTable, EmptyState, HeadCell, Row, SkeletonRows, Skeleton, THead, Tabs } from "@/components/ds";

interface Summary {
  totalDays: number;
  daysPresent: number;
  daysAbsent: number;
  percentPresent: number;
  cohortName: string;
}

interface DailyEntry {
  sessionPublicId: string;
  date: string;
  status: string;
  checkedInAt: string | null;
}

interface ClassEntry {
  sessionPublicId: string;
  date: string;
  subjectName: string;
  status: string;
  markedAt: string | null;
}

type Tier = "daily" | "class";

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-card border border-line bg-panel p-4">
      <span className="text-xs font-medium text-fg-muted">{label}</span>
      <span className="text-2xl font-semibold tabular-nums text-fg">{value}</span>
      {sub && <span className="text-xs text-fg-subtle">{sub}</span>}
    </div>
  );
}

const formatDate = (d: string) =>
  new Date(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
// B2: "Ask about this" on an ended record that could be wrong (absent or late), within the window.
const askable = (status: string, date: string) => (status === "ABSENT" || status === "LATE") && withinWindow(date);

const formatTime = (t: string | null) =>
  t ? new Date(t).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : "—";

export default function StudentAttendanceSection() {
  const [tier, setTier] = useState<Tier>("daily");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [daily, setDaily] = useState<DailyEntry[]>([]);
  const [classes, setClasses] = useState<ClassEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const questions = useMyQuestions();

  const cohort = useCohortParam();

  useEffect(() => {
    setIsLoading(true);
    setError(null);
    Promise.all([
      studentAttendanceApi.getSummary(cohort),
      studentAttendanceApi.getHistory(cohort),
      studentAttendanceApi.getClassHistory(cohort),
    ])
      .then(([s, h, c]) => {
        setSummary(s);
        setDaily(h);
        setClasses(c);
      })
      .catch((err) => setError(err.message))
      .finally(() => setIsLoading(false));
  }, [cohort]);

  if (isLoading) {
    return (
      <div aria-busy="true" className="space-y-6">
        <p className="sr-only">Loading…</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[0, 1, 2, 3].map((k) => <Skeleton key={k} className="h-24 rounded-card" />)}
        </div>
        <SkeletonRows rows={4} />
      </div>
    );
  }

  if (error) {
    return <Banner tone="danger">{error}</Banner>;
  }

  // Class rate counts LATE as attended (same rule as the daily summary) and
  // leaves still-open sessions out until they close.
  const closedClasses = classes.filter((c) => c.status !== "OPEN");
  const classAttended = closedClasses.filter((c) => c.status === "PRESENT" || c.status === "LATE").length;
  const classRate = closedClasses.length ? Math.round((classAttended * 100) / closedClasses.length) : 0;

  const isOpen = classes.some((c) => c.status === "OPEN");

  return (
    <div>
      {summary && <p className="mb-4 text-sm text-fg-muted">{summary.cohortName}</p>}

      <Tabs
        label="Attendance"
        tabs={[
          { id: "daily" as Tier, label: "Daily Check-In" },
          { id: "class" as Tier, label: <>Class Attendance{isOpen && <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-success align-middle" aria-label="live" />}</> },
        ]}
        value={tier}
        onChange={setTier}
      >
      {tier === "daily" && (
        <>
          {summary && (
            <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatCard label="Total Days" value={summary.totalDays} />
              <StatCard label="Present" value={summary.daysPresent} />
              <StatCard label="Absent" value={summary.daysAbsent} />
              <StatCard label="Rate" value={`${summary.percentPresent}%`} sub={`${summary.daysPresent} of ${summary.totalDays} days`} />
            </div>
          )}

          <h2 className="mb-3 text-base font-semibold text-fg">Daily check-ins</h2>
          {daily.length === 0 ? (
            <div className="rounded-card border border-line bg-panel">
              <EmptyState title="No resumption days recorded yet." />
            </div>
          ) : (
            <DataTable caption="Your daily check-ins">
              <THead>
                <tr>
                  <HeadCell>Date</HeadCell>
                  <HeadCell>Status</HeadCell>
                  <HeadCell align="right" hideOnPhone>Checked in</HeadCell>
                  <HeadCell align="right"><span className="sr-only">Questions</span></HeadCell>
                </tr>
              </THead>
              <tbody>
                {daily.map((entry) => (
                  <Row key={entry.sessionPublicId}>
                    <Cell className="whitespace-nowrap">{formatDate(entry.date)}</Cell>
                    <Cell><StatusBadge status={entry.status} /></Cell>
                    <Cell align="right" hideOnPhone className="text-xs tabular-nums text-fg-muted">{formatTime(entry.checkedInAt)}</Cell>
                    <Cell align="right">
                      {(questions.byItem.has(entry.sessionPublicId) || askable(entry.status, entry.date)) && (
                        <AskAboutThis kind="DAILY_CHECK_IN" itemPublicId={entry.sessionPublicId}
                          what={`Daily check-in on ${formatDate(entry.date)}`} current={entry.status}
                          existing={questions.byItem.get(entry.sessionPublicId)} onAsked={questions.reload} />
                      )}
                    </Cell>
                  </Row>
                ))}
              </tbody>
            </DataTable>
          )}
        </>
      )}

      {tier === "class" && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Classes" value={closedClasses.length} />
            <StatCard label="Attended" value={classAttended} />
            <StatCard label="Missed" value={closedClasses.length - classAttended} />
            <StatCard label="Rate" value={`${classRate}%`} sub={`${classAttended} of ${closedClasses.length} classes`} />
          </div>

          <h2 className="mb-3 text-base font-semibold text-fg">Class sessions</h2>
          {classes.length === 0 ? (
            <div className="rounded-card border border-line bg-panel">
              <EmptyState title="No class sessions recorded yet." />
            </div>
          ) : (
            <DataTable caption="Your class sessions">
              <THead>
                <tr>
                  <HeadCell>Date</HeadCell>
                  <HeadCell>Subject</HeadCell>
                  <HeadCell>Status</HeadCell>
                  <HeadCell align="right" hideOnPhone>Marked</HeadCell>
                  <HeadCell align="right"><span className="sr-only">Questions</span></HeadCell>
                </tr>
              </THead>
              <tbody>
                {classes.map((entry) => (
                  <Row key={entry.sessionPublicId}>
                    <Cell className="whitespace-nowrap">{formatDate(entry.date)}</Cell>
                    <Cell>{entry.subjectName}</Cell>
                    <Cell><StatusBadge status={entry.status} /></Cell>
                    <Cell align="right" hideOnPhone className="text-xs tabular-nums text-fg-muted">{formatTime(entry.markedAt)}</Cell>
                    <Cell align="right">
                      {(questions.byItem.has(entry.sessionPublicId) || askable(entry.status, entry.date)) && (
                        <AskAboutThis kind="CLASS_ATTENDANCE" itemPublicId={entry.sessionPublicId}
                          what={`${entry.subjectName} on ${formatDate(entry.date)}`} current={entry.status}
                          existing={questions.byItem.get(entry.sessionPublicId)} onAsked={questions.reload} />
                      )}
                    </Cell>
                  </Row>
                ))}
              </tbody>
            </DataTable>
          )}
        </>
      )}
      </Tabs>
    </div>
  );
}
