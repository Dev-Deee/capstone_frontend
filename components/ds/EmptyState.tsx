import { cx } from "./cx";

// One sentence and, at most, one action.
export function EmptyState({ title, children, action, className }: {
  title: React.ReactNode; children?: React.ReactNode; action?: React.ReactNode; className?: string;
}) {
  return (
    <div className={cx("flex flex-col items-center px-6 py-12 text-center", className)}>
      <p className="text-base font-medium text-fg">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-fg-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
