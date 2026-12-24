"use client";

import { forwardRef } from "react";
import { cx, focusRing } from "./cx";
import { useField } from "./Field";

export const controlClasses = (invalid: boolean, className?: string) => cx(
  "block w-full rounded-control border bg-panel px-3 text-sm text-fg placeholder:text-fg-subtle",
  "transition-colors duration-fast ease-calm disabled:cursor-not-allowed disabled:bg-canvas disabled:text-fg-subtle",
  invalid ? "border-danger" : "border-edge hover:border-fg-muted",
  focusRing, className,
);

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean };

// 44 px tall. Inside a Field it takes the field's id, description and error state.
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ invalid, className, id, ...rest }, ref) {
  const f = useField();
  const bad = invalid ?? f?.invalid ?? false;
  return (
    <input ref={ref} id={id ?? f?.id} aria-describedby={f?.describedBy} aria-invalid={bad || undefined}
      required={rest.required ?? f?.required} className={controlClasses(bad, cx("h-11", className))} {...rest} />
  );
});

type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean };

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ invalid, className, id, rows = 4, ...rest }, ref) {
  const f = useField();
  const bad = invalid ?? f?.invalid ?? false;
  return (
    <textarea ref={ref} id={id ?? f?.id} rows={rows} aria-describedby={f?.describedBy} aria-invalid={bad || undefined}
      required={rest.required ?? f?.required} className={controlClasses(bad, cx("py-2.5", className))} {...rest} />
  );
});

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean };

// A native select, styled like the input, with its own chevron.
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ invalid, className, id, children, ...rest }, ref) {
  const f = useField();
  const bad = invalid ?? f?.invalid ?? false;
  return (
    <div className="relative">
      <select ref={ref} id={id ?? f?.id} aria-describedby={f?.describedBy} aria-invalid={bad || undefined}
        required={rest.required ?? f?.required} className={controlClasses(bad, cx("h-11 appearance-none pr-9", className))} {...rest}>
        {children}
      </select>
      <svg className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
});
