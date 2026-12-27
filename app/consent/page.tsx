"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { consentApi, getAccessToken, type ConsentStatus } from "@/lib/api";
import { homeFor, useAuth } from "@/lib/auth-context";
import { Container } from "@/components/ds";
import Logo from "@/components/marketing/Logo";
import DeleteAccount from "@/components/sections/DeleteAccount";

// Shown when the account must (re)agree to the privacy notice: a newer
// version, a withdrawal, or an account that was never asked. Until then the
// backend answers CONSENT_REQUIRED to everything except this, the profile,
// account deletion and sign-out.
function ConsentContent() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const { roles, platformAdmin, isLoading, logout } = useAuth();
  const [status, setStatus] = useState<ConsentStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Only same-site paths — never an open redirect to another origin.
  const destination =
    next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/consent")
      ? next : homeFor(roles, platformAdmin);

  useEffect(() => {
    if (isLoading) return;
    if (!getAccessToken()) { router.replace("/login?next=/consent"); return; }
    consentApi.status()
      .then((s) => (s.consentRequired ? setStatus(s) : router.replace(destination)))
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Couldn't load your consent status"));
    // destination is derived from roles, which settle with isLoading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading]);

  async function agree(e: React.FormEvent) {
    e.preventDefault();
    if (!status) return;
    if (!agreed) { setError("Please tick the box to agree to the privacy notice."); return; }
    setError(null);
    setSubmitting(true);
    try {
      await consentApi.give("GENERAL", status.currentVersion);
      router.replace(destination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't record your consent");
      setSubmitting(false);
    }
  }

  if (loadError) {
    return <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800">{loadError}</div>;
  }
  if (!status) return <p className="text-sm text-gray-500">Loading…</p>;

  const why = status.consentWithdrawnAt && !status.consentGiven
    ? "You withdrew your consent, so Cadence can't be used with this account until you agree again."
    : status.consentGiven
      ? "The privacy notice has changed since you last agreed to it."
      : "Your account was created without this step.";

  return (
    <>
      <h1 className="text-2xl font-semibold text-gray-900">Review the privacy notice</h1>
      <p className="mt-2 text-[15px] text-gray-600">{why} Please read it and agree to continue.</p>

      <form onSubmit={agree} className="mt-8 space-y-4">
        <label className="flex items-start gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5" />
          <span>
            I consent to Cadence collecting and processing my data as described
            in the platform&apos;s privacy policy.
          </span>
        </label>
        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800">{error}</div>
        )}
        <button type="submit" disabled={submitting}
          className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-blue-600 text-[15px] font-medium text-white hover:bg-blue-700 disabled:opacity-50">
          {submitting ? "Saving…" : "Agree and continue"}
        </button>
      </form>

      <p className="mt-6 text-sm text-gray-600">
        Don&apos;t want to agree?{" "}
        <button type="button" onClick={() => logout()} className="font-medium text-blue-700 hover:underline">
          Sign out
        </button>
      </p>
      <p className="mt-2 text-xs text-gray-500">Notice version {status.currentVersion}</p>
      <div className="mt-10 border-t border-gray-200 pt-6">
        <DeleteAccount />
      </div>
    </>
  );
}

export default function ConsentPage() {
  return (
    <div className="min-h-screen bg-surface">
      <Container as="header" className="flex h-16 items-center"><Logo /></Container>
      <main className="mx-auto max-w-md px-6 pb-24 pt-10">
        <Suspense fallback={<p className="text-sm text-gray-500">Loading…</p>}>
          <ConsentContent />
        </Suspense>
      </main>
    </div>
  );
}
