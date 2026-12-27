"use client";

import { useEffect, useState } from "react";
import { courseApi, type Course } from "@/lib/api";
import CollapsibleGroup from "@/components/ui/CollapsibleGroup";
import MaterialLink from "@/components/courses/MaterialLink";
import { Banner, EmptyState, SkeletonRows } from "@/components/ds";

// A student's courses, newest first, each opening into its sections.
export default function StudentMaterials() {
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string> | null>(null);

  useEffect(() => {
    courseApi.mine().then(setCourses).catch((e) => setError(e instanceof Error ? e.message : "Couldn't load your materials"));
  }, []);

  if (error) return <Banner tone="danger">{error}</Banner>;
  if (!courses) {
    return (
      <div aria-busy="true" className="rounded-card border border-line bg-panel p-4">
        <p className="sr-only">Loading…</p>
        <SkeletonRows rows={3} />
      </div>
    );
  }
  if (courses.length === 0) {
    return (
      <section className="rounded-card border border-line bg-panel">
        <EmptyState title="No course materials yet">They appear here when your facilitator or institution shares them.</EmptyState>
      </section>
    );
  }

  // The newest course starts open.
  const openSet = open ?? new Set([courses[0].publicId]);
  const toggle = (id: string) => {
    const next = new Set(openSet);
    if (next.has(id)) next.delete(id); else next.add(id);
    setOpen(next);
  };

  return (
    <div className="space-y-3">
      {courses.map((c) => (
        <CollapsibleGroup key={c.publicId} title={c.title}
          meta={`${c.subjectName ? c.subjectName + " · " : ""}${c.materialCount} material${c.materialCount === 1 ? "" : "s"}`}
          open={openSet.has(c.publicId)} onToggle={() => toggle(c.publicId)}>
          <div className="space-y-4 px-4 py-4">
            {c.description && <p className="max-w-measure text-sm text-fg-muted">{c.description}</p>}
            {c.sections.length === 0 && <p className="text-sm text-fg-subtle">Nothing in this course yet</p>}
            {c.sections.map((s) => (
              <div key={s.publicId}>
                <h3 className="text-sm font-medium text-fg">{s.title}</h3>
                {s.materials.length === 0 ? (
                  <p className="mt-1 text-sm text-fg-subtle">Nothing here yet</p>
                ) : (
                  <ul className="mt-2 space-y-3">
                    {s.materials.map((m) => <li key={m.publicId}><MaterialLink material={m} /></li>)}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </CollapsibleGroup>
      ))}
    </div>
  );
}
