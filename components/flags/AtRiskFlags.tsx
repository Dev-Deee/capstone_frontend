"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { atRiskApi, type AtRiskFlag, type AtRiskStatus, type AtRiskType } from "@/lib/api";
import {
  Badge, Banner, Button, Card, Cell, DataTable, Dialog, EmptyState, Field, HeadCell, PageHeader,
  Row, Select, SkeletonRows, Textarea, THead, buttonClasses, type Tone,
} from "@/components/ds";

// At-risk attendance flags (PRD 13.3, 14; backend B1), for owners, admins with
// VIEW_AT_RISK_FLAGS and the facilitators of the subject. A flag is a nudge to
// check in with the student; the student never sees it. It stays until a
// person resolves it, even after the pattern goes away.

const STATUS: Record<AtRiskStatus, { label: string; tone: Tone }> = {
  OPEN: { label: "Open", tone: "warning" },
  ACKNOWLEDGED: { label: "Acknowledged", tone: "accent" },
  RESOLVED: { label: "Resolved", tone: "neutral" },
};

const TYPE: Record<AtRiskType, string> = {
  LOW_ATTENDANCE: "Low attendance",
  CONSECUTIVE_ABSENCES: "Missed in a row",
  SEVERAL_SUBJECTS: "Several subjects",
  LOW_DAILY_CHECK_IN: "Low daily check-in",
};

function StatusBadge({ status }: { status: AtRiskStatus }) {
  const s = STATUS[status] ?? { label: status, tone: "neutral" as Tone };
  return <Badge tone={s.tone} dot>{s.label}</Badge>;
}

function day(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function where(f: AtRiskFlag) {
  return f.subjectName ? `${f.cohortName} · ${f.subjectName}` : `${f.cohortName} · whole cohort`;
}

type StatusFilter = "ACTIVE" | AtRiskStatus | "ALL";

export function AtRiskList({ basePath }: { basePath: string }) {
  const [flags, setFlags] = useState<AtRiskFlag[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusFilter>("ACTIVE");
  const [cohort, setCohort] = useState("");
  const [subject, setSubject] = useState("");

  useEffect(() => {
    atRiskApi.list().then(setFlags).catch((e) => setError(e instanceof Error ? e.message : "Couldn't load the flags"));
  }, []);

  const cohorts = useMemo(() => uniq((flags ?? []).map((f) => [f.cohortPublicId, f.cohortName])), [flags]);
  const subjects = useMemo(() => uniq((flags ?? []).filter((f) => f.subjectPublicId && (!cohort || f.cohortPublicId === cohort))
    .map((f) => [f.subjectPublicId!, f.subjectName!])), [flags, cohort]);

  const shown = (flags ?? []).filter((f) =>
    (status === "ALL" || (status === "ACTIVE" ? f.status !== "RESOLVED" : f.status === status))
    && (!cohort || f.cohortPublicId === cohort)
    && (!subject || f.subjectPublicId === subject));

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title="At-risk attendance"
        description="Students whose attendance has a pattern worth a look. Students don't see these. A flag stays until someone resolves it."
      />
      {error && <Banner tone="danger" title="Couldn't load the flags">{error}</Banner>}
      {!error && flags === null && <SkeletonRows rows={5} />}
      {!error && flags !== null && flags.length === 0 && (
        <EmptyState title="No flags">
          When a student&apos;s attendance has a pattern worth a look, it shows up here. Patterns are checked every night.
        </EmptyState>
      )}
      {!error && flags !== null && flags.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Status" required>
              <Select value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
                <option value="ACTIVE">Open and acknowledged</option>
                <option value="OPEN">Open</option>
                <option value="ACKNOWLEDGED">Acknowledged</option>
                <option value="RESOLVED">Resolved</option>
                <option value="ALL">All</option>
              </Select>
            </Field>
            <Field label="Cohort" required>
              <Select value={cohort} onChange={(e) => { setCohort(e.target.value); setSubject(""); }}>
                <option value="">All cohorts</option>
                {cohorts.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </Select>
            </Field>
            <Field label="Subject" required>
              <Select value={subject} onChange={(e) => setSubject(e.target.value)}>
                <option value="">All subjects</option>
                {subjects.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </Select>
            </Field>
          </div>
          <p className="text-sm text-fg-muted" aria-live="polite">
            {shown.length === 1 ? "1 flag" : `${shown.length} flags`}
          </p>
          <DataTable caption="At-risk attendance flags">
            <THead>
              <tr>
                <HeadCell>Student</HeadCell>
                <HeadCell>Pattern</HeadCell>
                <HeadCell hideOnPhone>Where</HeadCell>
                <HeadCell>Status</HeadCell>
                <HeadCell hideOnPhone>Found</HeadCell>
              </tr>
            </THead>
            <tbody>
              {shown.map((f) => (
                <Row key={f.publicId}>
                  <Cell>
                    <Link href={`${basePath}/${f.publicId}`} className="font-medium text-accent hover:underline">{f.studentName}</Link>
                  </Cell>
                  <Cell>
                    <div className="font-medium">{TYPE[f.flagType] ?? f.flagType}</div>
                    <div className="text-xs text-fg-muted">{f.summary}</div>
                  </Cell>
                  <Cell hideOnPhone className="text-fg-muted">{where(f)}</Cell>
                  <Cell>
                    <div className="flex flex-col items-start gap-1">
                      <StatusBadge status={f.status} />
                      {!f.stillPresent && f.status !== "RESOLVED" && <span className="text-xs text-fg-muted">No longer present</span>}
                    </div>
                  </Cell>
                  <Cell hideOnPhone className="text-fg-muted">{day(f.detectedAt)}</Cell>
                </Row>
              ))}
              {shown.length === 0 && (
                <tr className="border-t border-line"><td colSpan={5} className="px-4 py-6 text-center text-fg-muted">No flags match these filters.</td></tr>
              )}
            </tbody>
          </DataTable>
        </>
      )}
    </div>
  );
}

function uniq(pairs: string[][]): [string, string][] {
  const m = new Map<string, string>();
  for (const [id, name] of pairs) if (id && !m.has(id)) m.set(id, name);
  return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
}

export function AtRiskDetail({ publicId, basePath }: { publicId: string; basePath: string }) {
  const [flag, setFlag] = useState<AtRiskFlag | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState<"ack" | "resolve" | null>(null);
  const [resolving, setResolving] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    atRiskApi.get(publicId).then(setFlag).catch((e) => setLoadError(e instanceof Error ? e.message : "Couldn't load this flag"));
  }, [publicId]);

  async function acknowledge() {
    setBusy("ack"); setActionError(null); setDone(null);
    try {
      setFlag(await atRiskApi.acknowledge(publicId));
      setDone("Marked as acknowledged.");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Couldn't update this flag");
    } finally { setBusy(null); }
  }

  async function resolve() {
    setBusy("resolve"); setActionError(null); setDone(null);
    try {
      setFlag(await atRiskApi.resolve(publicId, note));
      setResolving(false); setNote("");
      setDone("Flag resolved.");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Couldn't resolve this flag");
    } finally { setBusy(null); }
  }

  const back = <Link href={basePath} className={buttonClasses("quiet", "compact")}>Back to at-risk attendance</Link>;

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
        <PageHeader title="At-risk flag" actions={back} />
        <Banner tone="danger" title="Couldn't load this flag">{loadError}</Banner>
      </div>
    );
  }
  if (!flag) return <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6"><SkeletonRows rows={5} /></div>;

  const noteTooLong = note.length > 1000;

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <PageHeader title={flag.studentName} description={where(flag)} actions={back} />

      {done && <Banner tone="success">{done}</Banner>}
      {actionError && <Banner tone="danger" title="That didn't work">{actionError}</Banner>}

      <Card title={TYPE[flag.flagType] ?? flag.flagType} actions={<StatusBadge status={flag.status} />}>
        <div className="space-y-4 text-sm text-fg">
          {flag.summary && <p className="text-base">{flag.summary}.</p>}
          {!flag.stillPresent && flag.status !== "RESOLVED" && (
            <Banner tone="info" title="Pattern no longer present">
              The last nightly check didn&apos;t find it any more. The flag stays open until someone resolves it.
            </Banner>
          )}
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-3">
            <div><dt className="text-xs text-fg-muted">Found</dt><dd className="font-medium">{day(flag.detectedAt)}</dd></div>
            <div><dt className="text-xs text-fg-muted">Last checked</dt><dd className="font-medium">{day(flag.lastCheckedAt)}</dd></div>
            {flag.acknowledgedAt && (
              <div><dt className="text-xs text-fg-muted">Acknowledged</dt><dd className="font-medium">{day(flag.acknowledgedAt)}</dd></div>
            )}
          </dl>
          <p className="text-fg-muted">The student doesn&apos;t see this flag. It&apos;s a prompt to check in with them.</p>
        </div>
      </Card>

      {flag.status === "RESOLVED" ? (
        <Card title="Resolved" description={day(flag.resolvedAt)}>
          <p className="text-sm text-fg">{flag.note ? flag.note : "No note was left."}</p>
        </Card>
      ) : (
        <div className="flex flex-wrap gap-3">
          {flag.status === "OPEN" && (
            <Button variant="secondary" onClick={acknowledge} loading={busy === "ack"} disabled={busy !== null}>Acknowledge</Button>
          )}
          <Button onClick={() => { setActionError(null); setResolving(true); }} disabled={busy !== null}>Resolve</Button>
        </div>
      )}

      <Dialog
        open={resolving}
        onClose={() => { if (busy === null) setResolving(false); }}
        title="Resolve this flag"
        description="Say what you did or found, if it helps the next person. Staff who can see this flag can read the note; the student can't."
        footer={
          <>
            <Button variant="secondary" onClick={() => setResolving(false)} disabled={busy !== null}>Cancel</Button>
            <Button onClick={resolve} loading={busy === "resolve"} disabled={noteTooLong}>Resolve</Button>
          </>
        }
      >
        <Field label="Note" hint="Up to 1,000 characters." error={noteTooLong ? "The note is too long: 1,000 characters at most." : undefined}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} />
        </Field>
      </Dialog>
    </div>
  );
}
