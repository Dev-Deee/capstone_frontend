"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cx } from "./cx";

// A modal dialog on the native <dialog> element: focus moves in and is
// trapped, Escape closes it, focus returns to the opener afterwards, and the
// page behind is inert. Footer holds the actions, primary last. Rendered into
// <body>, so the layout it's written in (spacing utilities, transforms) can't
// move it.
export function Dialog({ open, onClose, title, description, children, footer, className }: {
  open: boolean; onClose: () => void; title: React.ReactNode; description?: React.ReactNode;
  children?: React.ReactNode; footer?: React.ReactNode; className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open, mounted]);
  if (!mounted) return null;
  return createPortal(
    <dialog ref={ref} aria-labelledby={titleId} aria-describedby={description ? descId : undefined}
      onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={cx("m-auto h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-card border border-line bg-panel p-0 text-fg shadow-overlay backdrop:bg-scrim/40", className)}>
      <div className="px-6 pt-5">
        <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
        {description && <p id={descId} className="mt-1.5 text-sm text-fg-muted">{description}</p>}
      </div>
      {children && <div className="px-6 pt-4">{children}</div>}
      {footer && <div className="flex flex-wrap justify-end gap-2 px-6 pb-5 pt-6">{footer}</div>}
      {!footer && <div className="pb-5" />}
    </dialog>,
    document.body,
  );
}
