"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { userApi } from "@/lib/api";
import { Field, Select } from "@/components/ds";

// A student may be in several cohorts at one institution (backend item 4b).
// Their attendance and assignments then cover all of them, unless they pick
// one here. The choice lives in ?cohort= so it survives tab changes and
// reloads. Students with one cohort never see this.

/** The cohort picked on this page, or undefined for "all my cohorts". */
export function useCohortParam(): string | undefined {
  return useSearchParams().get("cohort") ?? undefined;
}

export default function CohortSwitcher() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selected = params.get("cohort") ?? "";
  const [cohorts, setCohorts] = useState<{ publicId: string; name: string }[]>([]);

  useEffect(() => {
    userApi.getMe().then((me) => setCohorts(Array.isArray(me?.cohorts) ? me.cohorts : [])).catch(() => {});
  }, []);

  if (cohorts.length < 2) return null;

  function choose(value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set("cohort", value);
    else next.delete("cohort");
    const q = next.toString();
    router.replace(q ? `${pathname}?${q}` : pathname);
  }

  return (
    <div className="mb-4 max-w-xs">
      <Field label="Cohort" hint="You're in more than one cohort here." required>
        <Select value={cohorts.some((c) => c.publicId === selected) ? selected : ""} onChange={(e) => choose(e.target.value)}>
          <option value="">All my cohorts</option>
          {cohorts.map((c) => <option key={c.publicId} value={c.publicId}>{c.name}</option>)}
        </Select>
      </Field>
    </div>
  );
}
