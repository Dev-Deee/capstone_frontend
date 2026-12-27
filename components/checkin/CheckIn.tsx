"use client";

import Logo from "@/components/marketing/Logo";
import { Banner, Button, Container, Field, Input, Skeleton, cx } from "@/components/ds";

// The screens a student reaches from a check-in QR code: one card, centred,
// sized for a phone held in one hand. Presentation only; the pages own the logic.

export function CheckInFrame({ children, busy }: { children: React.ReactNode; busy?: boolean }) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Container as="header" className="flex h-16 items-center">
        <Logo />
      </Container>
      <main className="flex flex-1 items-start justify-center px-gutter pb-16 pt-4 sm:items-center sm:pt-0" aria-busy={busy || undefined}>
        <div className="w-full max-w-md rounded-card border border-line bg-panel p-6 sm:p-8">{children}</div>
      </main>
    </div>
  );
}

export function CheckInLoading() {
  return (
    <CheckInFrame busy>
      <p className="sr-only">Loading…</p>
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-4 h-7 w-3/4" />
      <Skeleton className="mt-3 h-4 w-full" />
      <Skeleton className="mt-8 h-14 w-full" />
      <Skeleton className="mt-3 h-12 w-full" />
    </CheckInFrame>
  );
}

export function CheckInUnavailable() {
  return (
    <CheckInFrame>
      <div className="text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-canvas text-fg-muted" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
            <circle cx="12" cy="12" r="9" /><path d="M12 7.5V12l3 2" />
          </svg>
        </span>
        <p className="mt-4 text-base font-semibold text-fg">Session not available</p>
        <p className="mt-1 text-sm text-fg-muted">This attendance session is not currently open.</p>
      </div>
    </CheckInFrame>
  );
}

// Eyebrow, title and what the student is checking in for.
export function CheckInHeading({ eyebrow, title, children }: { eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-accent">{eyebrow}</p>
      <h1 className="mt-3 text-2xl font-semibold text-fg">{title}</h1>
      <p className="mt-2 text-sm text-fg-muted">{children}</p>
    </div>
  );
}

// The code box: large, monospaced and spaced out so it can be checked against the screen at a glance.
export function CodeForm({ label, value, onChange, onSubmit, submitting, submitLabel, submittingLabel }: {
  label: string; value: string; onChange: (v: string) => void; onSubmit: (e: React.FormEvent) => void;
  submitting: boolean; submitLabel: string; submittingLabel: string;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label={label} required hint="It changes every 30 seconds. Enter the one on screen now.">
        <Input
          type="text" required placeholder="Enter the code shown on screen"
          autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="go"
          value={value} onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-14 text-center font-mono text-2xl font-semibold tracking-[0.3em] placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal"
        />
      </Field>
      <Button type="submit" loading={submitting} className="h-12 w-full text-base">
        {submitting ? submittingLabel : submitLabel}
      </Button>
    </form>
  );
}

export function CheckInMessage({ message }: { message: { type: "success" | "error"; text: string } }) {
  if (message.type === "error") return <Banner tone="danger">{message.text}</Banner>;
  return (
    <div role="status" className="flex flex-col items-center rounded-card bg-success-tint px-4 py-6 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-success text-panel" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      <p className="mt-3 text-base font-semibold text-fg">{message.text}</p>
    </div>
  );
}

export function CheckInStack({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx("mt-6 space-y-4", className)}>{children}</div>;
}
