"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { cx } from "./cx";

// Short confirmations after an action ("Invite sent"). Announced politely;
// errors that need action belong in a Banner or next to the field instead.
type ToastItem = { id: number; text: string; tone: "success" | "neutral" };
const Ctx = createContext<((text: string, tone?: ToastItem["tone"]) => void) | null>(null);

export function useToast() {
  const show = useContext(Ctx);
  if (!show) throw new Error("useToast needs a ToastProvider");
  return show;
}

export function ToastProvider({ children, duration = 5000 }: { children: React.ReactNode; duration?: number }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const show = useCallback((text: string, tone: ToastItem["tone"] = "success") => {
    setItems((list) => [...list, { id: next.current++, text, tone }]);
  }, []);
  const dismiss = (id: number) => setItems((list) => list.filter((t) => t.id !== id));
  return (
    <Ctx.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 sm:items-end sm:px-6">
        {items.map((t) => <Toast key={t.id} item={t} duration={duration} onDone={() => dismiss(t.id)} />)}
      </div>
    </Ctx.Provider>
  );
}

function Toast({ item, duration, onDone }: { item: ToastItem; duration: number; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, duration);
    return () => clearTimeout(t);
  }, [duration, onDone]);
  return (
    <div className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-card border border-line bg-panel px-4 py-3 text-sm text-fg shadow-overlay">
      <span className={cx("h-2 w-2 shrink-0 rounded-full", item.tone === "success" ? "bg-success" : "bg-fg-subtle")} aria-hidden="true" />
      <span className="flex-1">{item.text}</span>
      <button type="button" onClick={onDone} className="-mr-2 h-8 rounded-control px-2 text-xs font-medium text-fg-muted hover:text-fg">
        Dismiss
      </button>
    </div>
  );
}
