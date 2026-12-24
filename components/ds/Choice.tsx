import { forwardRef } from "react";
import { cx, focusRing } from "./cx";

// Checkbox and radio: the native control (so forms, keyboard and screen
// readers work unchanged), accent-coloured, with its label beside it. The
// whole row is the 44 px target.
type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: React.ReactNode; hint?: React.ReactNode;
};

function make(type: "checkbox" | "radio") {
  return forwardRef<HTMLInputElement, Props>(function Choice({ label, hint, className, disabled, ...rest }, ref) {
    return (
      <label className={cx("flex min-h-11 items-start gap-3 py-2.5 text-sm text-fg", disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer", className)}>
        <input ref={ref} type={type} disabled={disabled}
          className={cx("mt-0.5 h-4 w-4 shrink-0 border-edge accent-[rgb(var(--c-accent))]", type === "radio" ? "rounded-full" : "rounded", focusRing)} {...rest} />
        <span>
          {label}
          {hint && <span className="mt-0.5 block text-xs text-fg-subtle">{hint}</span>}
        </span>
      </label>
    );
  });
}

export const Checkbox = make("checkbox");
export const Radio = make("radio");

export function RadioGroup({ legend, children, className }: { legend: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <fieldset className={className}>
      <legend className="mb-1 text-sm font-medium text-fg">{legend}</legend>
      {children}
    </fieldset>
  );
}
