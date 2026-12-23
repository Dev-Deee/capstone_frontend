import { cx } from "./cx";

// A placeholder while content loads. It pulses only when motion is allowed.
// Put `aria-busy` on the region being loaded and a visually hidden "Loading…".
export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("rounded-control bg-line motion-safe:animate-pulse", className)} aria-hidden="true" />;
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="h-9 w-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
