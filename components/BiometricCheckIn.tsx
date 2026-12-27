"use client";

import { useState } from "react";
import type { BiometricChallenge, CheckInAssertion, CheckInRecord } from "@/lib/api";
import { BiometricError, signCheckIn } from "@/lib/webauthn";
import { Banner, Button } from "@/components/ds";

type Phase = "ready" | "working" | "cancelled" | "unavailable" | "rejected" | "network";

const NOTE: Record<Exclude<Phase, "ready" | "working">, string> = {
  cancelled: "Fingerprint / Face ID was cancelled or timed out. Your code is saved — try again.",
  unavailable: "This device couldn't run fingerprint / Face ID. Your code is saved — try again, or ask your facilitator to mark you present.",
  rejected: "We couldn't confirm it was you on this device. Try again, or ask your facilitator to mark you present.",
  network: "Connection problem — your code is saved. Try again when you're back online.",
};

// PRD Section 6.12 — the step after the code is accepted, for students with
// biometrics set up. The check-in stays "awaiting biometric" (not attendance)
// until this succeeds or a facilitator settles it with a manual override.
// The prompt needs a tap to start (browsers require a user gesture for it).
export default function BiometricCheckIn({
  record,
  reissue,
  confirm,
  onDone,
}: {
  record: CheckInRecord;
  reissue: (recordPublicId: string) => Promise<BiometricChallenge>;
  confirm: (recordPublicId: string, assertion: CheckInAssertion) => Promise<CheckInRecord>;
  onDone: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("ready");
  // The first attempt uses the challenge that came with the check-in; every
  // retry asks for a fresh one (challenges are single-use).
  const [challenge, setChallenge] = useState<BiometricChallenge | null>(record.biometric);

  async function attempt() {
    setPhase("working");
    let c = challenge;
    try {
      if (!c) c = await reissue(record.publicId);
    } catch (err) {
      setPhase(err instanceof TypeError ? "network" : "rejected");
      return;
    }
    setChallenge(null);

    let assertion: CheckInAssertion;
    try {
      assertion = await signCheckIn(c);
    } catch (err) {
      setPhase(err instanceof BiometricError ? err.kind : "unavailable");
      return;
    }

    try {
      await confirm(record.publicId, assertion);
      onDone();
    } catch (err) {
      setPhase(err instanceof TypeError ? "network" : "rejected");
    }
  }

  const note = phase === "ready" || phase === "working" ? null : NOTE[phase];

  return (
    <div className="space-y-4">
      <Banner tone="info">
        Code accepted. Confirm it&apos;s you with your fingerprint or Face ID to finish checking in.
      </Banner>
      {note && <Banner tone="warning">{note}</Banner>}
      <Button onClick={attempt} loading={phase === "working"} className="h-12 w-full text-base">
        {phase === "working" ? "Waiting for your device…" : phase === "ready" ? "Confirm with fingerprint / Face ID" : "Try again"}
      </Button>
      <p className="text-xs text-fg-subtle">
        Your fingerprint or face never leaves your device — Cadence only receives a signed confirmation.
      </p>
    </div>
  );
}
