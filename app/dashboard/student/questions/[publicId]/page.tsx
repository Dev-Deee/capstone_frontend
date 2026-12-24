"use client";

import { useParams } from "next/navigation";
import { MyQuestionDetail } from "@/components/disputes/Disputes";

export default function MyQuestionPage() {
  const { publicId } = useParams<{ publicId: string }>();
  return <MyQuestionDetail publicId={publicId} />;
}
