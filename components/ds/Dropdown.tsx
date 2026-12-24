"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cx, focusRing } from "./cx";

export type DropdownItem = { label: string; onSelect: () => void; destructive?: boolean; disabled?: boolean };

// A menu button: opens a list of actions. Arrow keys move, Enter picks,
// Escape closes and returns focus to the button. The trigger's accessible
// name is `label` (e.g. "Actions for Ada Obi").
export function Dropdown({ label, items, trigger, align = "end" }: {
  label: string; items: DropdownItem[]; trigger?: React.ReactNode; align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    if (open) (menu.current?.querySelectorAll<HTMLElement>("[role=menuitem]")[active])?.focus();
  }, [open, active]);

  function close() { setOpen(false); button.current?.focus(); }

  function onMenuKey(e: React.KeyboardEvent) {
    const n = items.length;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % n); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a - 1 + n) % n); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(n - 1); }
    else if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "Tab") setOpen(false);
  }

  return (
    <div className="relative inline-block">
      <button ref={button} type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
        onClick={() => { setActive(0); setOpen((o) => !o); }}
        onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setActive(0); setOpen(true); } }}
        className={cx("inline-flex h-11 min-w-11 items-center justify-center rounded-control text-fg-muted hover:bg-canvas hover:text-fg", focusRing)}>
        {trigger ?? (
          <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <circle cx="4" cy="10" r="1.5" /><circle cx="10" cy="10" r="1.5" /><circle cx="16" cy="10" r="1.5" />
          </svg>
        )}
      </button>
      {open && (
        <div ref={menu} id={id} role="menu" aria-label={label} onKeyDown={onMenuKey}
          className={cx("absolute z-30 mt-1 min-w-48 rounded-card border border-line bg-panel py-1 shadow-overlay", align === "end" ? "right-0" : "left-0")}>
          {items.map((it, i) => (
            <button key={it.label} role="menuitem" type="button" tabIndex={i === active ? 0 : -1} disabled={it.disabled}
              onClick={() => { close(); it.onSelect(); }}
              className={cx("flex h-11 w-full items-center px-4 text-left text-sm hover:bg-canvas focus:bg-canvas focus:outline-none disabled:opacity-50",
                it.destructive ? "text-danger" : "text-fg")}>
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
