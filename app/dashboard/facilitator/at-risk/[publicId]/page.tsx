"use client";

import { useParams } from "next/navigation";
import { AtRiskDetail } from "@/components/flags/AtRiskFlags";

export default function AtRiskFlagPage() {
  const { publicId } = useParams<{ publicId: string }>();
  return <AtRiskDetail publicId={publicId} basePath="/dashboard/facilitator/at-risk" />;
}
