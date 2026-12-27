"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { submissionApi, assignmentApi, extensionRequestApi } from "@/lib/api";
import { useCohortParam } from "@/components/student/CohortSwitcher";
import ListToolbar from "@/components/ui/ListToolbar";
import { gradeText } from "@/lib/grading";
import { AskAboutThis, useMyQuestions, withinWindow } from "@/components/disputes/Disputes";
import { Badge, Banner, Button, EmptyState, Input, SkeletonRows, Textarea, cx, type Tone } from "@/components/ds";

type SubmissionEntry = {
  submission: any;
  assignment: any;
};

type SubmitFormProps = {
  submissionPublicId: string;
  onSuccess: () => void;
};

function SubmitForm({ submissionPublicId, onSuccess }: SubmitFormProps) {
  const [mode, setMode] = useState<"link" | "file">("link");
  const [linkUrl, setLinkUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      if (mode === "link") {
        await submissionApi.submitLink(submissionPublicId, linkUrl);
      } else {
        if (!file) { setError("Please select a file."); setIsSubmitting(false); return; }
        await submissionApi.submitFile(submissionPublicId, file);
      }
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-card border border-line bg-canvas p-4">
      <div className="flex gap-2">
        <Button size="compact" variant={mode === "link" ? "primary" : "secondary"} aria-pressed={mode === "link"} onClick={() => setMode("link")}>
          Submit Link
        </Button>
        <Button size="compact" variant={mode === "file" ? "primary" : "secondary"} aria-pressed={mode === "file"} onClick={() => setMode("file")}>
          Submit File
        </Button>
      </div>
      {mode === "link" ? (
        <Input
          type="url"
          required
          aria-label="Link to your work"
          placeholder="https://…"
          value={linkUrl}
          onChange={(e) => setLinkUrl(e.target.value)}
        />
      ) : (
        <input
          type="file"
          required
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          aria-label="File to hand in"
          className="w-full text-sm text-fg-muted file:mr-3 file:h-9 file:rounded-control file:border file:border-edge file:bg-panel file:px-3 file:text-sm file:font-medium file:text-fg hover:file:bg-canvas"
        />
      )}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      <Button type="submit" loading={isSubmitting}>
        {isSubmitting ? "Submitting…" : "Submit"}
      </Button>
    </form>
  );
}

type ExtensionFormProps = {
  submissionPublicId: string;
  onSuccess: () => void;
};

function ExtensionForm({ submissionPublicId, onSuccess }: ExtensionFormProps) {
  const [requestedNewDeadline, setRequestedNewDeadline] = useState("");
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await extensionRequestApi.create(submissionPublicId, { requestedNewDeadline, reason });
      setSuccess(true);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit extension request");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (success) {
    return <p role="status" className="mt-2 text-xs text-success">Extension request submitted.</p>;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-card border border-line bg-canvas p-4">
      <p className="text-sm font-medium text-fg">Ask for more time — your facilitator decides</p>
      <Input
        type="datetime-local"
        required
        aria-label="New deadline you're asking for"
        value={requestedNewDeadline}
        onChange={(e) => setRequestedNewDeadline(e.target.value)}
      />
      <Textarea
        required
        aria-label="Reason"
        placeholder="Reason for extension…"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={2}
        className="resize-none"
      />
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      <Button type="submit" loading={isSubmitting}>
        {isSubmitting ? "Sending…" : "Send Request"}
      </Button>
    </form>
  );
}

type Group = "REDO" | "DUE" | "NEW" | "SUBMITTED" | "REVIEWED" | "MISSED";
type Filter = Group | "ALL";

const GROUPS: { value: Group; label: string; hint: string }[] = [
  { value: "REDO", label: "Needs redo", hint: "Your facilitator sent these back. Read their comments and hand in again." },
  { value: "DUE", label: "Due soon", hint: "Due in the next 3 days and not handed in yet." },
  { value: "NEW", label: "New", hint: "Not handed in yet, with time to spare." },
  { value: "SUBMITTED", label: "Submitted", hint: "Handed in and waiting for your facilitator." },
  { value: "REVIEWED", label: "Reviewed", hint: "Your grades and feedback, once your facilitator releases them." },
  { value: "MISSED", label: "Missed", hint: "The deadline passed without a hand-in." },
];
const SOON_MS = 3 * 86_400_000;

// Which pile an assignment belongs in, from the student's point of view. Uses
// the deadline that actually applies (an approved extension's, if any).
function groupOf(sub: any, a: any): Group {
  if (sub.status === "REDO_REQUESTED") return "REDO";
  if (sub.status === "REVIEWED") return "REVIEWED";
  if (sub.status === "SUBMITTED" || sub.status === "LATE_SUBMITTED") return "SUBMITTED";
  if (sub.status === "MISSING") return "MISSED";
  const due = new Date(sub.effectiveDeadline ?? a?.deadline).getTime();
  if (a?.status === "CLOSED" || due < Date.now()) return "MISSED";
  return due - Date.now() <= SOON_MS ? "DUE" : "NEW";
}

const deadlineOf = (sub: any, a: any) => new Date(sub.effectiveDeadline ?? a?.deadline);

function dueText(d: Date) {
  const ms = d.getTime() - Date.now();
  const abs = Math.abs(ms);
  const hours = Math.round(abs / 3_600_000);
  const days = Math.round(abs / 86_400_000);
  const span = hours < 24 ? `${hours} hour${hours === 1 ? "" : "s"}` : `${days} day${days === 1 ? "" : "s"}`;
  return ms >= 0 ? `Due in ${span}` : `Was due ${span} ago`;
}

const PILL: Record<string, [string, Tone]> = {
  REDO: ["Needs redo", "warning"],
  DUE: ["Due soon", "warning"],
  NEW: ["To do", "accent"],
  SUBMITTED: ["Submitted", "success"],
  LATE_SUBMITTED: ["Submitted late", "warning"],
  REVIEWED: ["Reviewed", "accent"],
  MISSED: ["Missed", "danger"],
};

function Pill({ kind }: { kind: string }) {
  const [label, tone] = PILL[kind] ?? [kind, "neutral" as Tone];
  return <Badge tone={tone}>{label}</Badge>;
}

// ?show=redo|due|missed opens on that pile (links from reminder notifications).
function requestedFilter(show: string | null): Filter | null {
  const g = show?.toUpperCase();
  return GROUPS.some((x) => x.value === g) ? (g as Group) : null;
}

export default function StudentAssignmentsSection() {
  const show = useSearchParams().get("show");
  const cohort = useCohortParam();
  const [entries, setEntries] = useState<SubmissionEntry[]>([]);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<Filter | null>(() => requestedFilter(show));
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<{ id: string; kind: "submit" | "extension" } | null>(null);
  const questions = useMyQuestions();

  function loadData() {
    submissionApi
      .getMine(cohort)
      .then((submissions) => Promise.all(
        submissions.map((sub: any) =>
          assignmentApi.getOne(sub.assignmentPublicId)
            .then((assignment) => ({ submission: sub, assignment }))
            .catch(() => ({ submission: sub, assignment: null })))
      ).then(setEntries))
      .catch((err: Error) => setMessage({ type: "error", text: err.message }))
      .finally(() => setIsLoading(false));
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadData(); }, [cohort]);
  // Following another reminder while already on this page switches the pile.
  useEffect(() => { const f = requestedFilter(show); if (f) setFilter(f); }, [show]);

  if (isLoading) {
    return (
      <div aria-busy="true" className="rounded-card border border-line bg-panel p-4">
        <p className="sr-only">Loading…</p>
        <SkeletonRows rows={4} />
      </div>
    );
  }

  const q = search.trim().toLowerCase();
  const grouped = entries
    .filter(({ assignment }) => !q || [assignment?.title, assignment?.description].some((v: string | undefined) => v?.toLowerCase().includes(q)))
    .map((e) => ({ ...e, group: groupOf(e.submission, e.assignment) }));
  const count = (g: Group) => grouped.filter((e) => e.group === g).length;
  // Open on the most pressing pile that has anything in it.
  const active: Filter = filter ?? (GROUPS.find((g) => count(g.value) > 0)?.value ?? "ALL");
  const visible = grouped
    .filter((e) => active === "ALL" || e.group === active)
    .sort((x, y) => {
      const dx = deadlineOf(x.submission, x.assignment).getTime(), dy = deadlineOf(y.submission, y.assignment).getTime();
      // Upcoming work soonest-first; finished or missed work most-recent-first.
      return x.group === "DUE" || x.group === "NEW" ? dx - dy : dy - dx;
    });
  const hint = GROUPS.find((g) => g.value === active)?.hint;

  return (
    <div className="space-y-4">
      {message && <Banner tone={message.type === "success" ? "success" : "danger"}>{message.text}</Banner>}

      <section className="rounded-card border border-line bg-panel">
        <ListToolbar
          count={visible.length}
          noun={visible.length === 1 ? "assignment" : "assignments"}
          segments={[
            ...GROUPS.map((g) => ({ value: g.value as Filter, label: g.label, count: count(g.value) })),
            { value: "ALL" as Filter, label: "All", count: grouped.length },
          ]}
          segment={active}
          onSegment={(v) => { setFilter(v); setOpen(null); }}
          search={search}
          onSearch={setSearch}
          searchPlaceholder="Assignment…"
        />
        {hint && <p className="border-b border-line px-4 py-2 text-xs text-fg-subtle">{hint}</p>}

        {entries.length === 0 ? (
          <EmptyState title="No assignments yet">They appear here when your facilitator publishes one.</EmptyState>
        ) : visible.length === 0 ? (
          <EmptyState title={q ? "No assignments match." : "Nothing here."} />
        ) : (
          <ul className="divide-y divide-line">
            {visible.map(({ submission, assignment, group }) => {
              const due = deadlineOf(submission, assignment);
              const firstHandIn = !submission.submittedAt;
              const allowed = submission.attemptsAllowed ?? assignment?.maxResubmissions ?? 0;
              const redo = group === "REDO";
              const redoOpen = redo && (!submission.redoDueAt || new Date(submission.redoDueAt).getTime() > Date.now());
              // A redo can be handed in until its redo-by date, even after the deadline.
              const canSubmit = (redoOpen || (assignment?.status === "OPEN" && due.getTime() > Date.now()
                && submission.status !== "REVIEWED" && submission.status !== "MISSING" && !redo))
                && (firstHandIn || (submission.resubmissionCount ?? 0) < allowed);
              const resubsLeft = Math.max(0, allowed - (submission.resubmissionCount ?? 0));
              const grade = gradeText(submission.gradingType, submission.maxMarks, submission.score, submission.passed);
              const extensionPending = submission.extensionStatus === "PENDING_APPROVAL";
              const canAskForTime = assignment && assignment.status !== "CLOSED" && !extensionPending
                && (group === "DUE" || group === "NEW" || group === "MISSED") && submission.status !== "MISSING";

              const isOpenRow = open?.id === submission.publicId;
              const pillKind = group === "SUBMITTED" ? submission.status : group;

              return (
                <li key={submission.publicId} className="px-4 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-medium text-fg">{assignment?.title ?? "Unknown assignment"}</h3>
                        <Pill kind={pillKind} />
                      </div>
                      {assignment?.description && <p className="mt-1 line-clamp-2 max-w-measure text-sm text-fg-muted">{assignment.description}</p>}
                      {assignment?.attachmentUrl && (
                        <a href={assignment.attachmentUrl} target="_blank" rel="noopener noreferrer"
                          className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-control border border-line px-2.5 py-1 text-xs text-accent hover:bg-accent-tint">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m21 11-8.6 8.6a5 5 0 0 1-7-7l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9" /></svg>
                          <span className="truncate">{assignment.attachmentName ?? "Attachment"}</span>
                        </a>
                      )}
                      <p className={cx("mt-1.5 text-xs", group === "DUE" || redo ? "text-warning" : group === "MISSED" ? "text-danger" : "text-fg-subtle")}>
                        {redo
                          ? (redoOpen ? `Redo by ${new Date(submission.redoDueAt).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`
                            : "The time to redo has passed. Ask your facilitator for more time")
                          : group === "SUBMITTED" || group === "REVIEWED"
                          ? `Handed in ${new Date(submission.submittedAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`
                          : dueText(due)}
                        {!redo && <>{" · "}{due.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</>}
                        {submission.extensionStatus === "APPROVED" && " · extended"}
                        {extensionPending && " · extension requested"}
                        {submission.extensionStatus === "DENIED" && " · extension declined"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {canAskForTime && (
                        <Button size="compact" variant="quiet" aria-expanded={isOpenRow && open?.kind === "extension"}
                          onClick={() => setOpen(isOpenRow && open?.kind === "extension" ? null : { id: submission.publicId, kind: "extension" })}>
                          Ask for more time
                        </Button>
                      )}
                      {canSubmit && (
                        <Button size="compact" aria-expanded={isOpenRow && open?.kind === "submit"}
                          onClick={() => setOpen(isOpenRow && open?.kind === "submit" ? null : { id: submission.publicId, kind: "submit" })}>
                          {firstHandIn ? "Hand in" : redo ? `Hand in again (${resubsLeft} left)` : `Resubmit (${resubsLeft} left)`}
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* The facilitator's review: a redo request at once, a grade once released */}
                  {(redo || (group === "REVIEWED" && submission.gradesReleased)) && (grade || submission.feedback) && (
                    <div className={cx("mt-3 max-w-measure rounded-card px-3 py-2", redo ? "bg-warning-tint" : "border border-line bg-canvas")}>
                      <p className="text-xs font-medium text-fg">
                        {redo ? "What to change" : grade ? `Grade: ${grade}` : "Feedback"}
                      </p>
                      {submission.feedback && <p className="mt-0.5 whitespace-pre-wrap text-sm text-fg">{submission.feedback}</p>}
                      {/* B2: a released grade can be questioned within the window. */}
                      {!redo && (questions.byItem.has(submission.publicId) || withinWindow(assignment?.gradesReleasedAt)) && (
                        <div className="mt-2">
                          <AskAboutThis kind="GRADE" itemPublicId={submission.publicId}
                            what={`The grade for ${assignment?.title ?? "this assignment"}`}
                            existing={questions.byItem.get(submission.publicId)} onAsked={questions.reload} />
                        </div>
                      )}
                    </div>
                  )}

                  {assignment?.clarificationNote && (
                    <div className="mt-3 max-w-measure rounded-card bg-warning-tint px-3 py-2">
                      <p className="text-xs font-medium text-fg">Note from your facilitator</p>
                      <p className="text-xs text-fg-muted">{assignment.clarificationNote}</p>
                    </div>
                  )}

                  {isOpenRow && open?.kind === "submit" && (
                    <div className="mt-3 max-w-measure">
                      <SubmitForm
                        submissionPublicId={submission.publicId}
                        onSuccess={() => {
                          setMessage({ type: "success", text: `"${assignment?.title}" handed in.` });
                          setOpen(null);
                          setIsLoading(true);
                          loadData();
                        }}
                      />
                    </div>
                  )}
                  {isOpenRow && open?.kind === "extension" && (
                    <div className="mt-3 max-w-measure">
                      <ExtensionForm
                        submissionPublicId={submission.publicId}
                        onSuccess={() => {
                          setMessage({ type: "success", text: "Extension request sent to your facilitator." });
                          setOpen(null);
                          setIsLoading(true);
                          loadData();
                        }}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
