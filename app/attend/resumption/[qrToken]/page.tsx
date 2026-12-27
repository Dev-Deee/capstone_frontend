"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { resumptionApi, getAccessToken } from "@/lib/api";
import type { CheckInRecord } from "@/lib/api";
import BiometricCheckIn from "@/components/BiometricCheckIn";
import { CheckInFrame, CheckInHeading, CheckInLoading, CheckInMessage, CheckInStack, CheckInUnavailable, CodeForm } from "@/components/checkin/CheckIn";

export default function AttendResumptionPage() {
  const params = useParams();
  const router = useRouter();
  const qrToken = params.qrToken as string;

  const [sessionInfo, setSessionInfo] = useState<{
    resumptionSessionPublicId: string;
    cohortName: string;
    isOpen: boolean;
  } | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const [code, setCode] = useState("");
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Set while the code is accepted but fingerprint / Face ID isn't confirmed yet.
  const [pending, setPending] = useState<CheckInRecord | null>(null);

  useEffect(() => {
    // Redirect to login if not authenticated.
    const token = getAccessToken();
    if (!token) {
      router.replace(`/login?next=${encodeURIComponent(`/attend/resumption/${qrToken}`)}`);
      return;
    }

    resumptionApi
      .getByQrToken(qrToken)
      .then((info) => setSessionInfo(info))
      .catch(() => setNotFound(true))
      .finally(() => setIsLoading(false));
  }, [qrToken, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setIsSubmitting(true);
    try {
      const record = await resumptionApi.markAttendance(code);
      setCode("");
      if (record?.status === "PENDING_BIOMETRIC") {
        setPending(record);
      } else {
        setMessage({ type: "success", text: "Resumption attendance marked successfully." });
      }
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to mark resumption attendance",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) return <CheckInLoading />;

  if (notFound || !sessionInfo) return <CheckInUnavailable />;

  return (
    <CheckInFrame>
      <CheckInHeading eyebrow="Daily check-in" title="Daily Resumption Check-In">
        You&apos;re checking in for:{" "}
        <span className="font-medium text-fg">{sessionInfo.cohortName}</span>
      </CheckInHeading>

      <CheckInStack>
        {message && <CheckInMessage message={message} />}

        {pending ? (
          <BiometricCheckIn
            record={pending}
            reissue={resumptionApi.biometricChallenge}
            confirm={resumptionApi.confirmBiometric}
            onDone={() => {
              setPending(null);
              setMessage({ type: "success", text: "Resumption attendance marked successfully." });
            }}
          />
        ) : (
          <CodeForm
            label="Resumption code" value={code} onChange={setCode} onSubmit={handleSubmit}
            submitting={isSubmitting} submitLabel="Check In" submittingLabel="Checking in…"
          />
        )}
      </CheckInStack>
    </CheckInFrame>
  );
}
