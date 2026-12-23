import { cx } from "./cx";

export type BannerTone = "info" | "success" | "warning" | "danger";

const tones: Record<BannerTone, string> = {
  info: "border-line bg-accent-tint text-fg",
  success: "border-transparent bg-success-tint text-fg",
  warning: "border-transparent bg-warning-tint text-fg",
  danger: "border-transparent bg-danger-tint text-fg",
};
const marks: Record<BannerTone, string> = { info: "bg-accent", success: "bg-success", warning: "bg-warning", danger: "bg-danger" };

// A message across the top of a page or card: what happened and what to do.
// Danger banners are alerts (read out at once); the others are status.
export function Banner({ tone = "info", title, children, action, className }: {
  tone?: BannerTone; title?: React.ReactNode; children?: React.ReactNode; action?: React.ReactNode; className?: string;
}) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cx("flex gap-3 rounded-card border px-4 py-3 text-sm", tones[tone], className)}>
      <span className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-full", marks[tone])} aria-hidden="true" />
      <div className="flex-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cx(title ? "mt-0.5" : "", "text-fg-muted")}>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}
