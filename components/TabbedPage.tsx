"use client";

import { Suspense, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PageHeader, Skeleton, Tabs as TabStrip } from "@/components/ds";

export type Tab = { id: string; label: string; content: ReactNode };

// Page title + tab bar, with the active tab kept in ?tab= so links and
// redirects from the old standalone pages can land on a specific tab.
// `toolbar` sits between the title and the tabs (the student's cohort
// switcher); its ?cohort= choice is kept when the tab changes.
type Props = { title: string; description?: string; eyebrow?: string; tabs: Tab[]; toolbar?: ReactNode };

function Tabs({ title, description, eyebrow, tabs, toolbar }: Props) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const requested = params.get("tab");
  const active = tabs.find((t) => t.id === requested) ?? tabs[0];

  return (
    <div className="p-6">
      <PageHeader eyebrow={eyebrow} title={title} description={description} />
      {toolbar}
      <TabStrip
        label={title}
        tabs={tabs}
        value={active.id}
        onChange={(id) => {
          const cohort = params.get("cohort");
          router.replace(`${pathname}?tab=${id}${cohort ? `&cohort=${encodeURIComponent(cohort)}` : ""}`);
        }}
      >
        {active.content}
      </TabStrip>
    </div>
  );
}

export default function TabbedPage(props: Props) {
  return (
    <Suspense fallback={<div className="space-y-3 p-6" aria-busy="true"><p className="sr-only">Loading…</p><Skeleton className="h-7 w-48" /><Skeleton className="h-4 w-80" /></div>}>
      <Tabs {...props} />
    </Suspense>
  );
}
