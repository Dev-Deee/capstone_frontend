"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { cx, focusRing } from "./cx";

export type NavItem = { href: string; label: string; icon?: React.ReactNode; badge?: number | string; badgeLabel?: string };

// The active item is the longest href that is the current path or a parent
// of it, so "/dashboard/student" doesn't light up on "/dashboard/student/learning".
export function activeHref(nav: NavItem[], current: string) {
  return nav.filter((n) => current === n.href || current.startsWith(n.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

// The app shell: a light sidebar on tablets and laptops; on phones a top bar
// whose "Open menu" button slides the same sidebar in as a drawer, closed by
// "Close menu", Escape or picking a link. (The names match today's shell and
// #20's mobile spec.) The institution switcher sits at the top of the
// sidebar; the account block at the bottom. headerExtra sits beside the brand
// in the sidebar on tablets and laptops (topBarExtra is its place on phones).
// contentClassName replaces the content wrapper's padding for pages that pad
// themselves.
export function AppShell({ brand, switcher, nav, current, account, topBarExtra, headerExtra, contentClassName, children }: {
  brand: React.ReactNode; switcher?: React.ReactNode; nav: NavItem[]; current: string;
  account?: React.ReactNode; topBarExtra?: React.ReactNode; headerExtra?: React.ReactNode;
  contentClassName?: string; children: React.ReactNode;
}) {
  const activeNav = activeHref(nav, current);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="min-h-screen bg-canvas text-fg">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-panel px-2 md:hidden">
        <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}
          className={cx("inline-flex h-11 w-11 items-center justify-center rounded-control text-fg-muted hover:bg-canvas", focusRing)}>
          <svg className="h-5 w-5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
            <path d="M3 5h14M3 10h14M3 15h14" />
          </svg>
        </button>
        <div className="flex-1">{brand}</div>
        {topBarExtra}
      </header>

      {open && <div className="fixed inset-0 z-30 bg-scrim/40 md:hidden" onClick={() => setOpen(false)} aria-hidden="true" />}

      <aside className={cx("fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-panel",
        "transition-transform duration-base ease-calm md:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
        <div className="flex h-14 items-center justify-between px-4">
          {brand}
          {headerExtra && <div className="hidden md:block">{headerExtra}</div>}
          <button type="button" onClick={() => setOpen(false)} aria-label="Close menu"
            className={cx("inline-flex h-11 w-11 items-center justify-center rounded-control text-fg-muted hover:bg-canvas md:hidden", focusRing)}>
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </div>
        {switcher && <div className="px-3 pb-3">{switcher}</div>}
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3">
          <ul className="space-y-0.5">
            {nav.map((n) => {
              const active = n.href === activeNav;
              return (
                <li key={n.href}>
                  <Link href={n.href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
                    className={cx("flex h-11 items-center justify-between rounded-control px-3 text-sm font-medium transition-colors duration-fast",
                      active ? "bg-accent-tint text-accent" : "text-fg-muted hover:bg-canvas hover:text-fg", focusRing)}>
                    <span className="flex min-w-0 items-center gap-3">
                      {n.icon && <span className={active ? "text-accent" : "text-fg-subtle"}>{n.icon}</span>}
                      <span className="truncate">{n.label}</span>
                    </span>
                    {n.badge ? (
                      <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-on-accent" aria-label={n.badgeLabel ?? `${n.badge} new`}>
                        {n.badge}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {account && <div className="border-t border-line p-3">{account}</div>}
      </aside>

      <main className="md:pl-64">
        <div className={contentClassName ?? "mx-auto max-w-6xl px-4 py-6 sm:px-6 md:py-8"}>{children}</div>
      </main>
    </div>
  );
}

// The institution switcher's look: label stacked over the full name.
export function SwitcherButton({ label, name, onClick }: { label: string; name: string; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={cx("flex w-full items-center justify-between gap-2 rounded-control border border-line px-3 py-2 text-left hover:bg-canvas", focusRing)}>
      <span className="min-w-0">
        <span className="block text-xs text-fg-subtle">{label}</span>
        <span className="block break-words text-sm font-medium text-fg">{name}</span>
      </span>
      <svg className="h-4 w-4 shrink-0 text-fg-muted" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M5 6l3-3 3 3M5 10l3 3 3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
