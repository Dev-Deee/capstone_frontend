"use client";

import { useId, useRef } from "react";
import { cx, focusRing } from "./cx";

// Tabs with the ARIA tabs pattern: arrow keys move between tabs, Home/End jump.
// Controlled: the screen owns which tab is selected (often from the URL).
export function Tabs<T extends string>({ tabs, value, onChange, label, children }: {
  tabs: Array<{ id: T; label: React.ReactNode }>; value: T; onChange: (id: T) => void;
  label: string; children: React.ReactNode;
}) {
  const base = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  function onKey(e: React.KeyboardEvent, i: number) {
    const last = tabs.length - 1;
    const next = e.key === "ArrowRight" ? (i === last ? 0 : i + 1)
      : e.key === "ArrowLeft" ? (i === 0 ? last : i - 1)
      : e.key === "Home" ? 0 : e.key === "End" ? last : null;
    if (next === null) return;
    e.preventDefault();
    onChange(tabs[next].id);
    refs.current[next]?.focus();
  }
  return (
    <div>
      <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((t, i) => {
          const selected = t.id === value;
          return (
            <button key={t.id} ref={(el) => { refs.current[i] = el; }} role="tab" type="button"
              id={`${base}-tab-${t.id}`} aria-selected={selected} aria-controls={`${base}-panel`}
              tabIndex={selected ? 0 : -1} onClick={() => onChange(t.id)} onKeyDown={(e) => onKey(e, i)}
              className={cx("-mb-px h-11 whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors duration-fast",
                selected ? "border-accent text-fg" : "border-transparent text-fg-muted hover:text-fg", focusRing)}>
              {t.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-tab-${value}`} className="pt-5">
        {children}
      </div>
    </div>
  );
}
