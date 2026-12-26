import { cx } from "./cx";

// The page container. "page": the public pages, 1440 px with 24/32 px gutters.
// "measure": a reading-width column (720 px) for forms and running text.
// App pages don't use this; AppShell's content area is already the container.
const SIZES = { page: "max-w-page px-gutter", measure: "max-w-measure" } as const;

export function Container({
  size = "page", as: Tag = "div", className, children,
}: { size?: keyof typeof SIZES; as?: "div" | "header" | "section" | "footer"; className?: string; children: React.ReactNode }) {
  return <Tag className={cx("mx-auto w-full", SIZES[size], className)}>{children}</Tag>;
}
