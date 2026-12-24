"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  disputeApi, type Dispute, type DisputeKind, type DisputeStatus, type ResolveDispute,
} from "@/lib/api";
import {
  Badge, Banner, Button, Card, Cell, DataTable, Dialog, EmptyState, Field, HeadCell, Input, PageHeader,
  Radio, RadioGroup, Row, Select, SkeletonRows, Textarea, THead, buttonClasses, type Tone,
} from "@/components/ds";

// Disputes (B2). A student asks about one of their own records: a class's
// attendance, a daily check-in or a released grade. Students see "Ask about
// this" and "My questions"; staff see "Disputes". Facilitators uphold in their
// own subjects; admins with the permission and the super admin also decline.
// Answers are final; the student can withdraw while it's unresolved.

const MAX_NOTE = 1000;
const WINDOW_DAYS = 14; // app.disputes.window-days; the server has the final say.
const STUDENT_BASE = "/dashboard/student/questions";

const ATTENDANCE_WORD: Record<string, string> = {
  PRESENT: "Present", LATE: "Late", ABSENT: "Absent", PENDING_BIOMETRIC: "Waiting for fingerprint check",
};

const KIND_LABEL: Record<DisputeKind, string> = {
  CLASS_ATTENDANCE: "Class attendance",
  DAILY_CHECK_IN: "Daily check-in",
  GRADE: "Grade",
};

function day(iso: string | null | undefined) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function errorText(e: unknown, fallback: string) {
  return e instanceof Error && e.message ? e.message : fallback;
}

function valueWord(d: Pick<Dispute, "kind" | "currentValue">) {
  return d.kind === "GRADE" ? d.currentValue : ATTENDANCE_WORD[d.currentValue] ?? d.currentValue;
}

// "Mathematics on 3 Dec 2026", "the daily check-in on 3 Dec 2026", "Essay 2"
function about(d: Pick<Dispute, "kind" | "itemLabel" | "itemDate">) {
  if (d.kind === "GRADE") return d.itemLabel;
  const what = d.kind === "DAILY_CHECK_IN" ? "Daily check-in" : d.itemLabel;
  return d.itemDate ? `${what} on ${day(d.itemDate)}` : what;
}

const unresolved = (d: Dispute) => d.status === "OPEN" || d.status === "IN_REVIEW";

// ── Student: words and badges ───────────────────────────────────────────────

function studentStatus(d: Dispute): { label: string; tone: Tone } {
  switch (d.status) {
    case "OPEN": return { label: "Waiting", tone: "warning" };
    case "IN_REVIEW": return { label: "Being looked at", tone: "accent" };
    case "RESOLVED": return { label: "Answered", tone: "success" };
    default: return { label: "Withdrawn", tone: "neutral" };
  }
}

function StudentBadge({ d }: { d: Dispute }) {
  const s = studentStatus(d);
  return <Badge tone={s.tone} dot>{s.label}</Badge>;
}

/** The student's questions, keyed by the record they're about (the latest one wins). */
export function useMyQuestions() {
  const [mine, setMine] = useState<Dispute[] | null>(null);
  const reload = useCallback(() => {
    disputeApi.mine().then(setMine).catch(() => setMine([]));
  }, []);
  useEffect(reload, [reload]);
  const byItem = useMemo(() => {
    const m = new Map<string, Dispute>();
    // Newest first from the API; keep the first non-withdrawn, else the newest.
    for (const d of mine ?? []) {
      const had = m.get(d.itemPublicId);
      if (!had || (had.status === "WITHDRAWN" && d.status !== "WITHDRAWN")) m.set(d.itemPublicId, d);
    }
    return m;
  }, [mine]);
  return { mine, byItem, reload };
}

/** Whether a record is still inside the window, going by its date. The server checks properly. */
export function withinWindow(iso: string | null | undefined) {
  if (!iso) return false;
  return Date.now() - new Date(iso).getTime() <= (WINDOW_DAYS + 1) * 24 * 3600 * 1000;
}

type AskProps = {
  kind: DisputeKind;
  itemPublicId: string;
  /** What it's about, as the student would say it: "Mathematics on 3 Dec". */
  what: string;
  /** For attendance: what the record says now (ABSENT when there's none). */
  current?: string;
  existing?: Dispute;
  onAsked: (d: Dispute) => void;
};

/**
 * "Ask about this" on a row, or a link to the question already asked. A
 * withdrawn question can be asked again; an answered one can't.
 */
export function AskAboutThis({ kind, itemPublicId, what, current, existing, onAsked }: AskProps) {
  const [open, setOpen] = useState(false);
  const [requested, setRequested] = useState<"PRESENT" | "LATE" | "">("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (existing && existing.status !== "WITHDRAWN") {
    return (
      <Link href={`${STUDENT_BASE}/${existing.publicId}`} className="inline-flex items-center gap-2 text-sm text-accent hover:underline">
        <span>Asked</span>
        <StudentBadge d={existing} />
      </Link>
    );
  }

  const attendance = kind !== "GRADE";
  const choices = (["PRESENT", "LATE"] as const).filter((s) => s !== current);
  const tooLong = reason.length > MAX_NOTE;
  const ready = reason.trim().length > 0 && !tooLong && (!attendance || requested !== "");

  function start() {
    setError(null);
    setReason("");
    setRequested(choices.length === 1 ? choices[0] : "");
    setOpen(true);
  }

  async function send() {
    setBusy(true); setError(null);
    try {
      const d = await disputeApi.raise({
        kind,
        reason: reason.trim(),
        ...(kind === "CLASS_ATTENDANCE" ? { sessionPublicId: itemPublicId } : {}),
        ...(kind === "DAILY_CHECK_IN" ? { resumptionSessionPublicId: itemPublicId } : {}),
        ...(kind === "GRADE" ? { submissionPublicId: itemPublicId } : {}),
        ...(attendance && requested ? { requestedStatus: requested } : {}),
      });
      setOpen(false);
      onAsked(d);
    } catch (e) {
      setError(errorText(e, "Couldn't send your question"));
    } finally { setBusy(false); }
  }

  return (
    <>
      <Button variant="quiet" size="compact" onClick={start}>Ask about this</Button>
      <Dialog
        open={open}
        onClose={() => { if (!busy) setOpen(false); }}
        title="Ask about this"
        description={attendance
          ? <>{what}. It says <strong>{ATTENDANCE_WORD[current ?? "ABSENT"] ?? current}</strong> now.</>
          : <>{what}. Say what you think was marked wrongly.</>}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={send} loading={busy} disabled={!ready}>Send</Button>
          </>
        }
      >
        <div className="space-y-4">
          {error && <Banner tone="danger" title="That didn't work">{error}</Banner>}
          {attendance && (
            <RadioGroup legend="What should it say?">
              {choices.map((s) => (
                <Radio key={s} name="requested" label={ATTENDANCE_WORD[s]} checked={requested === s} onChange={() => setRequested(s)} />
              ))}
            </RadioGroup>
          )}
          <Field label="What happened?" required
            hint="Your facilitator or an admin reads this. Up to 1,000 characters."
            error={tooLong ? "That's too long: 1,000 characters at most." : undefined}>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={4} />
          </Field>
          <p className="text-sm text-fg-muted">You&apos;ll be told when it&apos;s answered. The answer is final, but you can withdraw your question until then.</p>
        </div>
      </Dialog>
    </>
  );
}

// ── Student: My questions ───────────────────────────────────────────────────

export function MyQuestionsList() {
  const { mine } = useMyQuestions();
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <PageHeader title="My questions"
        description="Questions you've asked about your attendance or grades. Ask from a class, a daily check-in or a released grade, within 14 days." />
      {mine === null && <SkeletonRows rows={4} />}
      {mine !== null && mine.length === 0 && (
        <EmptyState title="No questions yet">
          If a class, a daily check-in or a released grade looks wrong, choose &ldquo;Ask about this&rdquo; next to it.
        </EmptyState>
      )}
      {mine !== null && mine.length > 0 && (
        <DataTable caption="My questions">
          <THead>
            <tr>
              <HeadCell>About</HeadCell>
              <HeadCell hideOnPhone>Asked</HeadCell>
              <HeadCell>Status</HeadCell>
            </tr>
          </THead>
          <tbody>
            {mine.map((d) => (
              <Row key={d.publicId}>
                <Cell>
                  <Link href={`${STUDENT_BASE}/${d.publicId}`} className="font-medium text-accent hover:underline">{about(d)}</Link>
                  <div className="text-xs text-fg-muted">{KIND_LABEL[d.kind]}</div>
                </Cell>
                <Cell hideOnPhone className="text-fg-muted">{day(d.createdAt)}</Cell>
                <Cell><StudentBadge d={d} /></Cell>
              </Row>
            ))}
          </tbody>
        </DataTable>
      )}
    </div>
  );
}

export function MyQuestionDetail({ publicId }: { publicId: string }) {
  const [d, setD] = useState<Dispute | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    disputeApi.get(publicId).then(setD).catch((e) => setLoadError(errorText(e, "Couldn't load this question")));
  }, [publicId]);

  async function withdraw() {
    setBusy(true); setError(null);
    try {
      setD(await disputeApi.withdraw(publicId));
      setConfirming(false);
    } catch (e) {
      setError(errorText(e, "Couldn't withdraw this question"));
      setConfirming(false);
    } finally { setBusy(false); }
  }

  const back = <Link href={STUDENT_BASE} className={buttonClasses("quiet", "compact")}>Back to my questions</Link>;
  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
        <PageHeader title="Question" actions={back} />
        <Banner tone="danger" title="Couldn't load this question">{loadError}</Banner>
      </div>
    );
  }
  if (!d) return <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6"><SkeletonRows rows={4} /></div>;

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <PageHeader title={about(d)} description={KIND_LABEL[d.kind]} actions={back} />
      {error && <Banner tone="danger" title="That didn't work">{error}</Banner>}

      {d.status === "RESOLVED" && (
        <Card title="Answer" description={day(d.resolvedAt)} actions={<StudentBadge d={d} />}>
          <div className="space-y-3 text-sm text-fg">
            <p className="text-base">
              {d.outcome === "UPHELD"
                ? (d.kind === "GRADE" ? `Your grade was changed. It's now ${d.currentValue}.` : `Your attendance was changed. It now says ${valueWord(d)}.`)
                : (d.kind === "GRADE" ? "Your grade stays as it was." : "Your attendance stays as it was.")}
            </p>
            {d.resolutionNote && <p className="whitespace-pre-wrap">{d.resolutionNote}</p>}
            {d.resolvedByName && <p className="text-fg-muted">Answered by {d.resolvedByName}. Answers are final.</p>}
          </div>
        </Card>
      )}

      <Card title="Your question" actions={d.status !== "RESOLVED" ? <StudentBadge d={d} /> : undefined}>
        <div className="space-y-4 text-sm text-fg">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-3">
            <div><dt className="text-xs text-fg-muted">{d.kind === "GRADE" ? "Grade" : "It says"}</dt><dd className="font-medium">{valueWord(d)}</dd></div>
            {d.requestedStatus && (
              <div><dt className="text-xs text-fg-muted">You asked for</dt><dd className="font-medium">{ATTENDANCE_WORD[d.requestedStatus]}</dd></div>
            )}
            <div><dt className="text-xs text-fg-muted">Asked</dt><dd className="font-medium">{day(d.createdAt)}</dd></div>
          </dl>
          <p className="whitespace-pre-wrap">{d.reason}</p>
          {d.status === "WITHDRAWN" && <p className="text-fg-muted">You withdrew this on {day(d.withdrawnAt)}. You can ask again from the record while it&apos;s within 14 days.</p>}
          {unresolved(d) && <p className="text-fg-muted">You&apos;ll be told when it&apos;s answered.</p>}
        </div>
      </Card>

      {unresolved(d) && (
        <div>
          <Button variant="secondary" onClick={() => setConfirming(true)}>Withdraw question</Button>
        </div>
      )}

      <Dialog open={confirming} onClose={() => { if (!busy) setConfirming(false); }} title="Withdraw this question?"
        description="Nobody will answer it. You can ask again while the record is within 14 days."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>Keep it</Button>
            <Button variant="destructive" onClick={withdraw} loading={busy}>Withdraw</Button>
          </>
        } />
    </div>
  );
}

/** Student home: questions waiting, and answers since. Hidden when there are none. */
export function MyQuestionsPanel() {
  const { mine } = useMyQuestions();
  if (!mine || mine.length === 0) return null;
  const waiting = mine.filter(unresolved).length;
  const answered = mine.filter((d) => d.status === "RESOLVED").slice(0, 3);
  return (
    <Card title="My questions" className="mt-6"
      actions={<Link href={STUDENT_BASE} className={buttonClasses("quiet", "compact")}>See all</Link>}>
      <div className="space-y-2 text-sm text-fg">
        <p>{waiting === 0 ? "Nothing waiting for an answer." : waiting === 1 ? "1 question waiting for an answer." : `${waiting} questions waiting for an answer.`}</p>
        {answered.length > 0 && (
          <ul className="space-y-1">
            {answered.map((d) => (
              <li key={d.publicId}>
                <Link href={`${STUDENT_BASE}/${d.publicId}`} className="text-accent hover:underline">{about(d)}</Link>
                <span className="text-fg-muted"> · answered {day(d.resolvedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

// ── Staff: words and badges ─────────────────────────────────────────────────

function staffStatus(d: Dispute): { label: string; tone: Tone } {
  switch (d.status) {
    case "OPEN": return { label: "Open", tone: "warning" };
    case "IN_REVIEW": return { label: "In review", tone: "accent" };
    case "RESOLVED": return d.outcome === "UPHELD" ? { label: "Upheld", tone: "success" } : { label: "Declined", tone: "neutral" };
    default: return { label: "Withdrawn", tone: "neutral" };
  }
}

function StaffBadge({ d }: { d: Dispute }) {
  const s = staffStatus(d);
  return <Badge tone={s.tone} dot>{s.label}</Badge>;
}

function askedFor(d: Dispute) {
  return d.kind === "GRADE" ? "Regrade" : `${ATTENDANCE_WORD[d.currentValue] ?? d.currentValue} → ${ATTENDANCE_WORD[d.requestedStatus ?? ""] ?? "?"}`;
}

type StatusFilter = "WAITING" | DisputeStatus | "ALL";

export function DisputeList({ basePath }: { basePath: string }) {
  const [all, setAll] = useState<Dispute[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusFilter>("WAITING");
  const [kind, setKind] = useState<DisputeKind | "">("");
  const [cohort, setCohort] = useState("");

  useEffect(() => {
    disputeApi.list().then(setAll).catch((e) => setError(errorText(e, "Couldn't load the disputes")));
  }, []);

  const cohorts = useMemo(() => {
    const m = new Map<string, string>();
    for (const d of all ?? []) m.set(d.cohortPublicId, d.cohortName);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [all]);

  const shown = (all ?? []).filter((d) =>
    (status === "ALL" || (status === "WAITING" ? unresolved(d) : d.status === status))
    && (!kind || d.kind === kind) && (!cohort || d.cohortPublicId === cohort));

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <PageHeader title="Disputes"
        description="Students asking about an attendance record or a grade. Upholding corrects the record; an answer is final." />
      {error && <Banner tone="danger" title="Couldn't load the disputes">{error}</Banner>}
      {!error && all === null && <SkeletonRows rows={5} />}
      {!error && all !== null && all.length === 0 && (
        <EmptyState title="No disputes">When a student asks about a record you can answer, it shows up here.</EmptyState>
      )}
      {!error && all !== null && all.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Status" required>
              <Select value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
                <option value="WAITING">Open and in review</option>
                <option value="OPEN">Open</option>
                <option value="IN_REVIEW">In review</option>
                <option value="RESOLVED">Answered</option>
                <option value="WITHDRAWN">Withdrawn</option>
                <option value="ALL">All</option>
              </Select>
            </Field>
            <Field label="Kind" required>
              <Select value={kind} onChange={(e) => setKind(e.target.value as DisputeKind | "")}>
                <option value="">All kinds</option>
                <option value="CLASS_ATTENDANCE">Class attendance</option>
                <option value="DAILY_CHECK_IN">Daily check-in</option>
                <option value="GRADE">Grade</option>
              </Select>
            </Field>
            <Field label="Cohort" required>
              <Select value={cohort} onChange={(e) => setCohort(e.target.value)}>
                <option value="">All cohorts</option>
                {cohorts.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </Select>
            </Field>
          </div>
          <p className="text-sm text-fg-muted" aria-live="polite">{shown.length === 1 ? "1 dispute" : `${shown.length} disputes`}</p>
          <DataTable caption="Disputes">
            <THead>
              <tr>
                <HeadCell>Student</HeadCell>
                <HeadCell>About</HeadCell>
                <HeadCell hideOnPhone>Asked for</HeadCell>
                <HeadCell>Status</HeadCell>
                <HeadCell hideOnPhone>Raised</HeadCell>
              </tr>
            </THead>
            <tbody>
              {shown.map((d) => (
                <Row key={d.publicId}>
                  <Cell>
                    <Link href={`${basePath}/${d.publicId}`} className="font-medium text-accent hover:underline">{d.studentName}</Link>
                    <div className="text-xs text-fg-muted">{d.cohortName}</div>
                  </Cell>
                  <Cell>
                    <div className="font-medium">{about(d)}</div>
                    <div className="text-xs text-fg-muted">{KIND_LABEL[d.kind]}</div>
                  </Cell>
                  <Cell hideOnPhone className="text-fg-muted">{askedFor(d)}</Cell>
                  <Cell>
                    <div className="flex flex-col items-start gap-1">
                      <StaffBadge d={d} />
                      {d.passedToAdminAt && unresolved(d) && <span className="text-xs text-fg-muted">Passed to an admin</span>}
                    </div>
                  </Cell>
                  <Cell hideOnPhone className="text-fg-muted">{day(d.createdAt)}</Cell>
                </Row>
              ))}
              {shown.length === 0 && (
                <tr className="border-t border-line"><td colSpan={5} className="px-4 py-6 text-center text-fg-muted">No disputes match these filters.</td></tr>
              )}
            </tbody>
          </DataTable>
        </>
      )}
    </div>
  );
}

type Acting = "uphold" | "decline" | "pass" | null;

export function DisputeDetail({ publicId, basePath }: { publicId: string; basePath: string }) {
  const [d, setD] = useState<Dispute | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [acting, setActing] = useState<Acting>(null);
  const [busy, setBusy] = useState<Acting | "review">(null);
  const [note, setNote] = useState("");
  const [corrected, setCorrected] = useState<"PRESENT" | "LATE">("PRESENT");
  const [score, setScore] = useState("");
  const [passed, setPassed] = useState<"" | "true" | "false">("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    disputeApi.get(publicId).then(setD).catch((e) => setLoadError(errorText(e, "Couldn't load this dispute")));
  }, [publicId]);

  function open(which: Acting) {
    setError(null); setDone(null); setNote(""); setScore(""); setPassed(""); setFeedback("");
    if (d?.requestedStatus) setCorrected(d.requestedStatus);
    setActing(which);
  }

  async function run(which: Acting | "review", call: () => Promise<Dispute>, message: string) {
    setBusy(which); setError(null); setDone(null);
    try {
      setD(await call());
      setActing(null);
      setNote(""); setScore(""); setPassed(""); setFeedback("");
      setDone(message);
    } catch (e) {
      setError(errorText(e, "That didn't work"));
    } finally { setBusy(null); }
  }

  const back = <Link href={basePath} className={buttonClasses("quiet", "compact")}>Back to disputes</Link>;
  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
        <PageHeader title="Dispute" actions={back} />
        <Banner tone="danger" title="Couldn't load this dispute">{loadError}</Banner>
      </div>
    );
  }
  if (!d) return <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6"><SkeletonRows rows={5} /></div>;

  const noteTooLong = note.length > MAX_NOTE;
  const grade = d.kind === "GRADE";
  function upholdBody(): ResolveDispute | null {
    const body: ResolveDispute = { outcome: "UPHELD", ...(note.trim() ? { note: note.trim() } : {}) };
    if (!grade) return { ...body, correctedStatus: corrected };
    if (d!.gradingType === "MARKS" || d!.gradingType === "PERCENTAGE") {
      if (score.trim() === "" || Number.isNaN(Number(score))) return null;
      body.score = Number(score);
    }
    if (d!.gradingType === "PASS_FAIL") {
      if (passed === "") return null;
      body.passed = passed === "true";
    }
    if (feedback.trim()) body.feedback = feedback.trim();
    if (d!.gradingType === "FEEDBACK_ONLY" && !body.feedback) return null;
    return body;
  }
  const uphold = upholdBody();

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <PageHeader title={d.studentName} description={`${about(d)} · ${KIND_LABEL[d.kind]} · ${d.cohortName}`} actions={back} />
      {done && <Banner tone="success">{done}</Banner>}
      {error && <Banner tone="danger" title="That didn't work">{error}</Banner>}

      <Card title="The question" actions={<StaffBadge d={d} />}>
        <div className="space-y-4 text-sm text-fg">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-3">
            <div><dt className="text-xs text-fg-muted">{grade ? "Grade now" : "Record says"}</dt><dd className="font-medium">{valueWord(d)}</dd></div>
            {d.requestedStatus && (
              <div><dt className="text-xs text-fg-muted">Should say, says the student</dt><dd className="font-medium">{ATTENDANCE_WORD[d.requestedStatus]}</dd></div>
            )}
            <div><dt className="text-xs text-fg-muted">Raised</dt><dd className="font-medium">{day(d.createdAt)}</dd></div>
          </dl>
          <p className="whitespace-pre-wrap">{d.reason}</p>
        </div>
      </Card>

      {d.adminNote && (
        <Card title="Passed to an admin" description={`${d.passedByName ?? "A facilitator"} · ${day(d.passedToAdminAt)}`}>
          <p className="whitespace-pre-wrap text-sm text-fg">{d.adminNote}</p>
          <p className="mt-2 text-xs text-fg-muted">Only admins see this note. The student doesn&apos;t.</p>
        </Card>
      )}

      {d.status === "RESOLVED" && (
        <Card title={d.outcome === "UPHELD" ? "Upheld" : "Declined"} description={`${d.resolvedByName ?? ""} · ${day(d.resolvedAt)}`}>
          <p className="text-sm text-fg">{d.resolutionNote ? d.resolutionNote : "No note was left."}</p>
          <p className="mt-2 text-xs text-fg-muted">The student sees this note. Answers are final.</p>
        </Card>
      )}
      {d.status === "WITHDRAWN" && <Banner tone="info" title="Withdrawn">The student withdrew this on {day(d.withdrawnAt)}.</Banner>}

      {unresolved(d) && (d.canUphold || d.canDecline || d.canPass) && (
        <div className="flex flex-wrap gap-3">
          {d.status === "OPEN" && (
            <Button variant="secondary" loading={busy === "review"} disabled={busy !== null}
              onClick={() => run("review", () => disputeApi.startReview(publicId), "Marked as in review.")}>Start review</Button>
          )}
          {d.canUphold && <Button onClick={() => open("uphold")} disabled={busy !== null}>Uphold</Button>}
          {d.canDecline && <Button variant="secondary" onClick={() => open("decline")} disabled={busy !== null}>Decline</Button>}
          {d.canPass && <Button variant="secondary" onClick={() => open("pass")} disabled={busy !== null}>Pass to an admin</Button>}
        </div>
      )}
      {unresolved(d) && d.canPass && !d.canDecline && (
        <p className="text-sm text-fg-muted">You can uphold this. To decline it, pass it to an admin.</p>
      )}

      <Dialog open={acting === "uphold"} onClose={() => { if (busy === null) setActing(null); }} title="Uphold this dispute"
        description={grade ? "Enter the corrected grade. It's changed the same way as a regrade, and the change is audited."
          : "The record is corrected the same way as a manual change, and the change is audited."}
        footer={
          <>
            <Button variant="secondary" onClick={() => setActing(null)} disabled={busy !== null}>Cancel</Button>
            <Button loading={busy === "uphold"} disabled={!uphold || noteTooLong}
              onClick={() => uphold && run("uphold", () => disputeApi.resolve(publicId, uphold), "Upheld. The student has been told it was answered.")}>Uphold</Button>
          </>
        }>
        <div className="space-y-4">
          {!grade && (
            <RadioGroup legend="Correct it to">
              {(["PRESENT", "LATE"] as const).filter((s) => s !== d.currentValue).map((s) => (
                <Radio key={s} name="corrected" label={ATTENDANCE_WORD[s]} checked={corrected === s} onChange={() => setCorrected(s)} />
              ))}
            </RadioGroup>
          )}
          {grade && (d.gradingType === "MARKS" || d.gradingType === "PERCENTAGE") && (
            <Field label={d.gradingType === "MARKS" ? `New mark, out of ${d.maxMarks ?? 100}` : "New percentage"} required hint={`Now: ${d.currentValue}.`}>
              <Input type="number" inputMode="decimal" min={0} max={d.gradingType === "MARKS" ? d.maxMarks ?? 100 : 100} step="any"
                value={score} onChange={(e) => setScore(e.target.value)} />
            </Field>
          )}
          {grade && d.gradingType === "PASS_FAIL" && (
            <RadioGroup legend="New result">
              <Radio name="passed" label="Pass" checked={passed === "true"} onChange={() => setPassed("true")} />
              <Radio name="passed" label="Fail" checked={passed === "false"} onChange={() => setPassed("false")} />
            </RadioGroup>
          )}
          {grade && (
            <Field label="New feedback" required={d.gradingType === "FEEDBACK_ONLY"}
              hint={d.gradingType === "FEEDBACK_ONLY" ? "Replaces the current feedback." : "Optional. Replaces the current feedback; leave it empty to keep it."}>
              <Textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} rows={3} />
            </Field>
          )}
          <Field label="Note to the student" hint="Optional. The student sees it. Up to 1,000 characters."
            error={noteTooLong ? "The note is too long: 1,000 characters at most." : undefined}>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
          </Field>
        </div>
      </Dialog>

      <Dialog open={acting === "decline"} onClose={() => { if (busy === null) setActing(null); }} title="Decline this dispute"
        description="The record stays as it is. Say why: the student sees this note, and the answer is final."
        footer={
          <>
            <Button variant="secondary" onClick={() => setActing(null)} disabled={busy !== null}>Cancel</Button>
            <Button loading={busy === "decline"} disabled={!note.trim() || noteTooLong}
              onClick={() => run("decline", () => disputeApi.resolve(publicId, { outcome: "NOT_UPHELD", note: note.trim() }), "Declined. The student has been told it was answered.")}>Decline</Button>
          </>
        }>
        <Field label="Why it isn't upheld" required hint="Up to 1,000 characters."
          error={noteTooLong ? "The note is too long: 1,000 characters at most." : undefined}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} />
        </Field>
      </Dialog>

      <Dialog open={acting === "pass"} onClose={() => { if (busy === null) setActing(null); }} title="Pass to an admin"
        description="An admin who handles disputes for this cohort can then uphold or decline it. Only admins see your note, not the student."
        footer={
          <>
            <Button variant="secondary" onClick={() => setActing(null)} disabled={busy !== null}>Cancel</Button>
            <Button loading={busy === "pass"} disabled={!note.trim() || noteTooLong}
              onClick={() => run("pass", () => disputeApi.passToAdmin(publicId, note.trim()), "Passed to an admin.")}>Pass to an admin</Button>
          </>
        }>
        <Field label="Note for the admins" required hint="Up to 1,000 characters."
          error={noteTooLong ? "The note is too long: 1,000 characters at most." : undefined}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} />
        </Field>
      </Dialog>
    </div>
  );
}

/** Staff homes: how many disputes are waiting. Hidden when the viewer has none at all. */
export function DisputesPanel({ basePath }: { basePath: string }) {
  const [all, setAll] = useState<Dispute[] | null>(null);
  useEffect(() => { disputeApi.list().then(setAll).catch(() => setAll([])); }, []);
  if (!all || all.length === 0) return null;
  const waiting = all.filter(unresolved);
  const fresh = waiting.filter((d) => d.status === "OPEN").length;
  return (
    <Card title="Disputes" className="mt-6"
      actions={<Link href={basePath} className={buttonClasses("quiet", "compact")}>Open disputes</Link>}>
      <p className="text-sm text-fg">
        {waiting.length === 0 ? "Nothing waiting." : `${waiting.length} waiting for an answer${fresh ? `, ${fresh} not yet looked at` : ""}.`}
      </p>
    </Card>
  );
}
