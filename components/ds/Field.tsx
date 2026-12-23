"use client";

import { createContext, useContext, useId } from "react";
import { cx } from "./cx";

// A form field: label, the control, an optional hint and an error. The control
// gets its id, aria-describedby and aria-invalid from here, so every input is
// labelled and its error is read out with it.
type FieldCtx = { id: string; describedBy?: string; invalid: boolean; required?: boolean };
const Ctx = createContext<FieldCtx | null>(null);

export function useField() {
  return useContext(Ctx);
}

export function Field({ label, hint, error, required, id, children, className }: {
  label: React.ReactNode; hint?: React.ReactNode; error?: React.ReactNode; required?: boolean;
  id?: string; children: React.ReactNode; className?: string;
}) {
  const auto = useId();
  const fid = id ?? auto;
  const hintId = hint ? `${fid}-hint` : undefined;
  const errorId = error ? `${fid}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;
  return (
    <Ctx.Provider value={{ id: fid, describedBy, invalid: Boolean(error), required }}>
      <div className={cx("space-y-1.5", className)}>
        <label htmlFor={fid} className="block text-sm font-medium text-fg">
          {label}
          {!required && <span className="font-normal text-fg-subtle"> (optional)</span>}
        </label>
        {children}
        {hint && !error && <p id={hintId} className="text-xs text-fg-subtle">{hint}</p>}
        {error && <p id={errorId} className="text-xs text-danger">{error}</p>}
      </div>
    </Ctx.Provider>
  );
}
