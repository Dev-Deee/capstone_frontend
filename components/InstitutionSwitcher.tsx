"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { institutionApi, userApi, type MembershipSummary } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

const roleWord = (roles: string[]) =>
  roles.includes("SUPER_ADMIN") ? "Owner" : roles.includes("ADMIN") ? "Admin"
  : roles.includes("FACILITATOR") ? "Facilitator" : roles.includes("STUDENT") ? "Student" : "";

// Sits at the top of the sidebar: shows the institution this session is
// working in (label over the full name), and opens a menu below to switch,
// create another, or leave.
export default function InstitutionSwitcher() {
  const { switchInstitution, platformAdmin, logout, institutionPublicId } = useAuth();
  const [mine, setMine] = useState<MembershipSummary[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  // Reload whenever the session's institution changes, so the label and the
  // "switch to" list always reflect where this session is actually working.
  useEffect(() => { institutionApi.mine().then(setMine).catch(() => {}); }, [institutionPublicId]);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onClick); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const current = mine.find((m) => m.current);
  const others = mine.filter((m) => !m.current && m.active);

  async function go(id: string) {
    setBusy(true); setError(null);
    try { await switchInstitution(id); setOpen(false); }
    catch (e) { setError(e instanceof Error ? e.message : "Couldn't switch"); }
    finally { setBusy(false); }
  }

  async function leave() {
    setBusy(true); setError(null);
    try {
      await userApi.leaveInstitution();
      await logout(); // this session belonged to the institution just left
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't leave");
      setBusy(false);
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => { setOpen((v) => !v); setConfirmLeave(false); }}
        aria-haspopup="menu" aria-expanded={open}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-control border border-line px-3 py-2 text-left transition-colors hover:bg-canvas focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
      >
        <span className="min-w-0">
          <span className="block text-xs text-fg-subtle">Institution</span>
          <span className="block break-words text-sm font-medium text-fg">{current?.institutionName ?? (platformAdmin ? "Platform" : "…")}</span>
        </span>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="shrink-0 text-fg-muted" aria-hidden="true">
          <path d="M5 6l3-3 3 3M5 10l3 3 3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div role="menu" className="absolute left-0 right-0 top-full z-10 mt-2 overflow-hidden rounded-card border border-line bg-panel text-fg shadow-overlay">
          {others.length > 0 && (
            <div className="py-1">
              <p className="px-3 pb-1 pt-2 text-xs text-fg-subtle">Switch to</p>
              {others.map((m) => (
                <button key={m.institutionPublicId} role="menuitem" disabled={busy} onClick={() => go(m.institutionPublicId)}
                  className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-canvas disabled:opacity-50">
                  <span className="truncate">{m.institutionName}</span>
                  <span className="shrink-0 text-xs text-fg-subtle">{roleWord(m.roles)}</span>
                </button>
              ))}
            </div>
          )}
          <div className="border-t border-line py-1">
            <Link href="/dashboard/new-institution" role="menuitem" onClick={() => setOpen(false)}
              className="flex min-h-11 items-center px-3 text-sm text-fg hover:bg-canvas">+ Create another institution</Link>
            {platformAdmin && (
              <Link href="/dashboard/platform" role="menuitem" onClick={() => setOpen(false)}
                className="flex min-h-11 items-center px-3 text-sm text-fg hover:bg-canvas">All institutions (platform)</Link>
            )}
            {current && (confirmLeave ? (
              <div className="px-3 py-2 text-xs">
                <p className="text-fg-muted">Leave {current.institutionName}? You&rsquo;ll be signed out.</p>
                <div className="mt-2 flex gap-3">
                  <button onClick={leave} disabled={busy} className="min-h-11 font-medium text-danger hover:underline">Leave</button>
                  <button onClick={() => setConfirmLeave(false)} className="min-h-11 text-fg-muted hover:text-fg">Cancel</button>
                </div>
              </div>
            ) : (
              <button role="menuitem" onClick={() => setConfirmLeave(true)}
                className="flex min-h-11 w-full items-center px-3 text-left text-sm text-danger hover:bg-danger-tint">Leave this institution</button>
            ))}
          </div>
          {error && <p className="border-t border-line px-3 py-2 text-xs text-danger">{error}</p>}
        </div>
      )}
    </div>
  );
}
