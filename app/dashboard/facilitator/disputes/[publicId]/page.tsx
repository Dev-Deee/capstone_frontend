"use client";

import { useParams } from "next/navigation";
import { DisputeDetail } from "@/components/disputes/Disputes";

export default function DisputePage() {
  const { publicId } = useParams<{ publicId: string }>();
  return <DisputeDetail publicId={publicId} basePath="/dashboard/facilitator/disputes" />;
}
