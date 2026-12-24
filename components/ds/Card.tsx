import { cx } from "./cx";

// A bordered panel. No shadow. Title and actions sit in an optional header.
export function Card({ title, description, actions, children, className, as: Tag = "section" }: {
  title?: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode;
  children?: React.ReactNode; className?: string; as?: "section" | "div" | "article";
}) {
  return (
    <Tag className={cx("rounded-card border border-line bg-panel", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            {title && <h2 className="text-base font-semibold text-fg">{title}</h2>}
            {description && <p className="mt-1 text-sm text-fg-muted">{description}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      {children !== undefined && <div className="px-5 py-4">{children}</div>}
    </Tag>
  );
}
