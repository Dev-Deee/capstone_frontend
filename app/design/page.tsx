import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Gallery from "./Gallery";

export const metadata: Metadata = { title: "Design system · Cadence", robots: { index: false } };

// Dev-only: every component and state of the design system. Not served in
// production builds.
export default function DesignPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Gallery />;
}
