"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  overrideReviewApi, platformOverrideReviewApi, type FlagStatus, type OverrideReviewFlag,
} from "@/lib/api";
import {
  Badge, Banner, Button, Card, Cell, DataTable, Dialog, EmptyState, Field, HeadCell, PageHeader,
  Row, SkeletonRows, Textarea, THead, buttonClasses, type Tone,
} from "@/components/ds";

// Override review flags (PRD 6.6): a facilitator's share of manual attendance
// overrides went over the alert rate. Reviewers at the institution see them
// at /dashboard/{super-admin|admin}/override-reviews; flags nobody there could
// review go to the platform console. A flag is a prompt to talk, not a finding.

const STATUS: Record<FlagStatus, { label: string; tone: Tone }> = {
  OPEN: { label: "Open", tone: "warning" },
  ACKNOWLEDGED: { label: "Acknowledged", tone: "accent" },
  RESOLVED: { label: "Resolved", tone: "neutral" },
};

export function FlagStatusBadge({ status }: { status: FlagStatus }) {
  const s = STATUS[status] ?? { label: status, tone: "neutral" as Tone };
  return <Badge tone={s.tone} dot>{s.label}</Badge>;
}

function day(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function windowText(f: OverrideReviewFlag) {
  return `${day(f.windowStart)} to ${day(f.windowEnd)}`;
}

function rateText(f: OverrideReviewFlag) {
  if (f.ratePercent == null) return "Not shown";
  return `${f.ratePercent}%`;
}

function api(platform: boolean) {
  return platform ? platformOverrideReviewApi : overrideReviewApi;
}

export function OverrideReviewList({ basePath, platform = false }: { basePath: string; platform?: boolean }) {
  const [flags, setFlags] = useState<OverrideReviewFlag[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showResolved, setShowResolved] = useState(false);

  useEffect(() => {
    api(platform).list().then(setFlags).catch((e) => setError(e instanceof Error ? e.message : "Couldn't load the reviews"));
  }, [platform]);

  const shown = (flags ?? []).filter((f) => showResolved || f.status !== "RESOLVED");
  const resolvedCount = (flags ?? []).filter((f) => f.status === "RESOLVED").length;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Override reviews"
        description={platform
          ? "Facilitators whose manual attendance overrides went over the alert rate, at institutions where no one else could review them."
          : "Facilitators whose manual attendance overrides went over the alert rate. A review is a prompt to check in with them, not a finding."}
      />
      {error && <Banner tone="danger" title="Couldn't load the reviews">{error}</Banner>}
      {!error && flags === null && <SkeletonRows rows={4} />}
      {!error && flags !== null && flags.length === 0 && (
        <EmptyState title="Nothing to review">
          When a facilitator's share of manual overrides goes over the alert rate, it shows up here.
        </EmptyState>
      )}
      {!error && flags !== null && flags.length > 0 && (
        <>
          <DataTable caption="Override reviews">
            <THead>
              <tr>
                <HeadCell>Facilitator</HeadCell>
                {platform && <HeadCell hideOnPhone>Institution</HeadCell>}
                <HeadCell>Status</HeadCell>
                <HeadCell align="right">Override rate</HeadCell>
                <HeadCell hideOnPhone>Period</HeadCell>
              </tr>
            </THead>
            <tbody>
              {shown.map((f) => (
                <Row key={f.publicId}>
                  <Cell>
                    <Link href={`${basePath}/${f.publicId}`} className="font-medium text-accent hover:underline">
                      {f.facilitatorName}
                    </Link>
                  </Cell>
                  {platform && <Cell hideOnPhone>{f.institutionName}</Cell>}
                  <Cell><FlagStatusBadge status={f.status} /></Cell>
                  <Cell align="right">{rateText(f)}</Cell>
                  <Cell hideOnPhone className="text-fg-muted">{windowText(f)}</Cell>
                </Row>
              ))}
              {shown.length === 0 && (
                <tr className="border-t border-line"><td colSpan={platform ? 5 : 4} className="px-4 py-6 text-center text-fg-muted">No open reviews.</td></tr>
              )}
            </tbody>
          </DataTable>
          {resolvedCount > 0 && (
            <Button variant="quiet" size="compact" onClick={() => setShowResolved((v) => !v)} aria-pressed={showResolved}>
              {showResolved ? "Hide resolved" : `Show resolved (${resolvedCount})`}
            </Button>
          )}
        </>
      )}
    </div>
  );
}

export function OverrideReviewDetail({ publicId, basePath, platform = false }: { publicId: string; basePath: string; platform?: boolean }) {
  const [flag, setFlag] = useState<OverrideReviewFlag | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState<"ack" | "resolve" | null>(null);
  const [resolving, setResolving] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    try {
      if (platform) {
        const found = (await platformOverrideReviewApi.list()).find((f) => f.publicId === publicId);
        if (!found) throw new Error("This review doesn't exist, or it isn't yours to see.");
        setFlag(found);
      } else {
        setFlag(await overrideReviewApi.get(publicId));
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Couldn't load this review");
    }
  }, [platform, publicId]);

  useEffect(() => { load(); }, [load]);

  async function acknowledge() {
    setBusy("ack"); setActionError(null); setDone(null);
    try {
      setFlag(await api(platform).acknowledge(publicId));
      setDone("Marked as acknowledged.");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Couldn't update this review");
    } finally { setBusy(null); }
  }

  async function resolve() {
    setBusy("resolve"); setActionError(null); setDone(null);
    try {
      setFlag(await api(platform).resolve(publicId, note));
      setResolving(false); setNote("");
      setDone("Review resolved.");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Couldn't resolve this review");
    } finally { setBusy(null); }
  }

  const back = <Link href={basePath} className={buttonClasses("quiet", "compact")}>Back to override reviews</Link>;

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
        <PageHeader title="Override review" actions={back} />
        <Banner tone="danger" title="Couldn't load this review">{loadError}</Banner>
      </div>
    );
  }
  if (!flag) {
    return <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6"><SkeletonRows rows={5} /></div>;
  }

  const partial = flag.ratePercent == null;
  const noteTooLong = note.length > 2000;

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title={`Override review: ${flag.facilitatorName}`}
        description={platform ? flag.institutionName : `Flagged ${day(flag.createdAt)}`}
        actions={back}
      />

      {done && <Banner tone="success">{done}</Banner>}
      {actionError && <Banner tone="danger" title="That didn't work">{actionError}</Banner>}

      <Card title="What was found" actions={<FlagStatusBadge status={flag.status} />}>
        <div className="space-y-4 text-sm text-fg">
          {partial ? (
            <p>
              {flag.facilitatorName}&apos;s share of manual attendance overrides from {windowText(flag)} went over the
              alert rate of {flag.alertPercent}%. You look after only some of the cohorts they teach, so you see
              those cohorts&apos; figures and not the totals.
            </p>
          ) : (
            <p>
              From {windowText(flag)}, {flag.overrideCount} of {flag.facilitatorName}&apos;s {flag.recordCount} attendance
              records were manual overrides: {flag.ratePercent}%. The alert rate is {flag.alertPercent}%, and the
              target is under {flag.targetPercent}%.
            </p>
          )}
          <p className="text-fg-muted">
            Overrides are often right, for example when the code didn&apos;t work for a class. This is a prompt to
            check in with the facilitator, not a finding.
          </p>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-3">
            <div><dt className="text-xs text-fg-muted">Override rate</dt><dd className="font-medium">{rateText(flag)}</dd></div>
            <div><dt className="text-xs text-fg-muted">Alert rate</dt><dd className="font-medium">{flag.alertPercent}%</dd></div>
            <div><dt className="text-xs text-fg-muted">Target</dt><dd className="font-medium">Under {flag.targetPercent}%</dd></div>
          </dl>
        </div>
      </Card>

      {flag.cohorts.length > 0 && (
        <DataTable caption="Overrides by cohort">
          <THead>
            <tr>
              <HeadCell>Cohort</HeadCell>
              <HeadCell align="right">Overrides</HeadCell>
              <HeadCell align="right">Records</HeadCell>
            </tr>
          </THead>
          <tbody>
            {flag.cohorts.map((c) => (
              <Row key={c.cohortPublicId}>
                <Cell>{c.cohortName}</Cell>
                <Cell align="right">{c.overrideCount}</Cell>
                <Cell align="right">{c.recordCount}</Cell>
              </Row>
            ))}
          </tbody>
        </DataTable>
      )}

      {flag.status === "RESOLVED" ? (
        <Card title="Resolved" description={day(flag.resolvedAt)}>
          <p className="text-sm text-fg">{flag.note ? flag.note : "No note was left."}</p>
        </Card>
      ) : (
        <div className="flex flex-wrap gap-3">
          {flag.status === "OPEN" && (
            <Button variant="secondary" onClick={acknowledge} loading={busy === "ack"} disabled={busy !== null}>
              Acknowledge
            </Button>
          )}
          <Button onClick={() => { setActionError(null); setResolving(true); }} disabled={busy !== null}>
            Resolve
          </Button>
        </div>
      )}
      {flag.status === "ACKNOWLEDGED" && flag.acknowledgedAt && (
        <p className="text-sm text-fg-muted">Acknowledged {day(flag.acknowledgedAt)}.</p>
      )}

      <Dialog
        open={resolving}
        onClose={() => { if (busy === null) setResolving(false); }}
        title="Resolve this review"
        description="Say what you found or agreed, if it helps whoever reads this later. The note isn't shown to the facilitator."
        footer={
          <>
            <Button variant="secondary" onClick={() => setResolving(false)} disabled={busy !== null}>Cancel</Button>
            <Button onClick={resolve} loading={busy === "resolve"} disabled={noteTooLong}>Resolve</Button>
          </>
        }
      >
        <Field label="Note" hint="Up to 2,000 characters." error={noteTooLong ? "The note is too long: 2,000 characters at most." : undefined}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} />
        </Field>
      </Dialog>
    </div>
  );
}
