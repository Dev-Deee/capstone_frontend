"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { notificationApi, type AppNotification } from "@/lib/api";
import type { UnreadCount } from "@/components/notifications/useUnreadCount";
import NotificationItem from "@/components/notifications/NotificationItem";

// The bell in the app shell: unread badge, and a panel with the latest
// notifications, "Mark all read" and a link to the full list. The count is
// polled once by the layout and shared by every bell. The panel renders at
// page level, so the sidebar's clipping and transform can't cut it off.
export default function NotificationBell({ unread }: { unread: UnreadCount }) {
  const router = useRouter();
  const { count, setCount, refresh } = unread;
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    notificationApi.list(0, 8).then((r) => setItems(r.items)).catch(() => setItems([]));
    const close = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !panelRef.current?.contains(t)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  async function openItem(n: AppNotification) {
    setOpen(false);
    if (!n.read) {
      setCount((c) => Math.max(0, c - 1));
      notificationApi.markRead(n.publicId).catch(() => refresh());
    }
    if (n.linkRoute) router.push(n.linkRoute);
  }

  async function markAll() {
    await notificationApi.markAllRead().catch(() => {});
    setItems((list) => list?.map((n) => ({ ...n, read: true })) ?? null);
    setCount(0);
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={count > 0 ? `Notifications, ${count} unread` : "Notifications"}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative grid h-11 w-11 place-items-center rounded-control text-fg-muted transition-colors hover:bg-canvas hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-none text-on-accent ring-2 ring-panel">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>

      {open && createPortal(
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Notifications"
          className="fixed inset-x-2 top-16 z-[60] overflow-hidden rounded-card border border-line bg-panel text-left shadow-overlay md:inset-x-auto md:left-[16.75rem] md:top-3 md:w-96"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="text-sm font-semibold text-fg">Notifications</h2>
            {count > 0 && (
              <button type="button" onClick={markAll} className="text-xs font-medium text-accent hover:underline">
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-y-auto divide-y divide-line">
            {items === null ? (
              <p className="px-4 py-6 text-sm text-fg-subtle motion-safe:animate-pulse">Loading…</p>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-fg-subtle">You&apos;re all caught up.</p>
            ) : (
              items.map((n) => <NotificationItem key={n.publicId} n={n} onOpen={openItem} />)
            )}
          </div>
          <Link href="/dashboard/notifications" onClick={() => setOpen(false)}
            className="block border-t border-line px-4 py-3 text-center text-xs font-medium text-accent hover:bg-canvas">
            See all notifications
          </Link>
        </div>,
        document.body,
      )}
    </div>
  );
}
