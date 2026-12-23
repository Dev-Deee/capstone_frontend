import { cx, focusRing } from "./cx";

// A data table. The header sticks while the table scrolls inside its own
// container. On phones, columns marked `hideOnPhone` drop out, and what's
// left scrolls sideways inside the card, never the page.
export function DataTable({ caption, children, maxHeight, className }: {
  caption: string; children: React.ReactNode; maxHeight?: string; className?: string;
}) {
  return (
    <div className={cx("overflow-auto rounded-card border border-line bg-panel", className)} style={maxHeight ? { maxHeight } : undefined}>
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export function THead({ children }: { children: React.ReactNode }) {
  return <thead className="sticky top-0 z-10 bg-panel shadow-[inset_0_-1px_0_rgb(var(--c-line))]">{children}</thead>;
}

export function HeadCell({ children, align = "left", hideOnPhone, className }: {
  children?: React.ReactNode; align?: "left" | "right"; hideOnPhone?: boolean; className?: string;
}) {
  return (
    <th scope="col" className={cx("whitespace-nowrap px-4 py-3 text-xs font-medium text-fg-muted",
      align === "right" ? "text-right" : "text-left", hideOnPhone && "hidden md:table-cell", className)}>
      {children}
    </th>
  );
}

export function Row({ children, selected, onOpen, label }: {
  children: React.ReactNode; selected?: boolean; onOpen?: () => void; label?: string;
}) {
  return (
    <tr onClick={onOpen} onKeyDown={onOpen ? (e) => { if (e.key === "Enter") onOpen(); } : undefined}
      tabIndex={onOpen ? 0 : undefined} aria-label={onOpen ? label : undefined} aria-selected={selected || undefined}
      className={cx("border-t border-line", selected && "bg-accent-tint", onOpen && cx("cursor-pointer hover:bg-canvas", focusRing))}>
      {children}
    </tr>
  );
}

export function Cell({ children, align = "left", hideOnPhone, className }: {
  children?: React.ReactNode; align?: "left" | "right"; hideOnPhone?: boolean; className?: string;
}) {
  return (
    <td className={cx("px-4 py-3 align-middle text-fg", align === "right" && "text-right", hideOnPhone && "hidden md:table-cell", className)}>
      {children}
    </td>
  );
}
