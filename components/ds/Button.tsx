import { forwardRef } from "react";
import { cx, focusRing } from "./cx";
import { Spinner } from "./Spinner";

export type ButtonVariant = "primary" | "secondary" | "quiet" | "destructive";
export type ButtonSize = "default" | "compact";

const variants: Record<ButtonVariant, string> = {
  // The one thing to press on a screen.
  primary: "bg-accent text-on-accent hover:bg-accent-hover",
  // Other actions next to a primary one.
  secondary: "border border-edge bg-panel text-fg hover:bg-canvas",
  // Low-emphasis actions in toolbars, rows and dialogs ("Cancel").
  quiet: "text-accent hover:bg-accent-tint",
  // Deletes or withdraws something; always asks first.
  destructive: "bg-danger text-on-danger hover:bg-danger-hover",
};

const sizes: Record<ButtonSize, string> = {
  default: "h-11 px-4 text-sm",   // 44 px: the touch target
  compact: "h-9 px-3 text-sm",    // 36 px: desktop toolbars only
};

export function buttonClasses(variant: ButtonVariant = "primary", size: ButtonSize = "default", className?: string) {
  return cx(
    "inline-flex items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap",
    "transition-colors duration-fast ease-calm disabled:cursor-not-allowed disabled:opacity-50",
    focusRing, variants[variant], sizes[size], className,
  );
}

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner and disables the button. Pass the in-progress text as children ("Saving…"). */
  loading?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant = "primary", size = "default", loading = false, disabled, className, children, type = "button", ...rest }, ref,
) {
  return (
    <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined}
      className={buttonClasses(variant, size, className)} {...rest}>
      {loading && <Spinner />}
      {children}
    </button>
  );
});
