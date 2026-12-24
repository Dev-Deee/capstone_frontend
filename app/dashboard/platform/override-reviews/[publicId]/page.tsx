"use client";

import { useParams } from "next/navigation";
import { OverrideReviewDetail } from "@/components/flags/OverrideReviews";

export default function OverrideReviewPage() {
  const { publicId } = useParams<{ publicId: string }>();
  return <OverrideReviewDetail publicId={publicId} basePath="/dashboard/platform/override-reviews" platform />;
}
