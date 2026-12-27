"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { sessionApi, attendanceApi, getAccessToken } from "@/lib/api";
import type { CheckInRecord } from "@/lib/api";
import BiometricCheckIn from "@/components/BiometricCheckIn";
import { CheckInFrame, CheckInHeading, CheckInLoading, CheckInMessage, CheckInStack, CheckInUnavailable, CodeForm } from "@/components/checkin/CheckIn";

export default function AttendSessionPage() {
  const params = useParams();
  const router = useRouter();
  const qrToken = params.qrToken as string;

  const [sessionInfo, setSessionInfo] = useState<{
    sessionPublicId: string;
    cohortName: string;
    subjectName: string;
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
    // Redirect to login if not authenticated — use redirect param so the
    // student lands back here after signing in.
    const token = getAccessToken();
    if (!token) {
      router.replace(`/login?next=${encodeURIComponent(`/attend/session/${qrToken}`)}`);
      return;
    }

    sessionApi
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
      const record = await attendanceApi.mark(code);
      setCode("");
      if (record?.status === "PENDING_BIOMETRIC") {
        setPending(record);
      } else {
        setMessage({ type: "success", text: "Attendance marked successfully." });
      }
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to mark attendance",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) return <CheckInLoading />;

  if (notFound || !sessionInfo) return <CheckInUnavailable />;

  return (
    <CheckInFrame>
      <CheckInHeading eyebrow="Class check-in" title="Mark Attendance">
        You&apos;re marking attendance for:{" "}
        <span className="font-medium text-fg">
          {sessionInfo.cohortName} — {sessionInfo.subjectName}
        </span>
      </CheckInHeading>

      <CheckInStack>
        {message && <CheckInMessage message={message} />}

        {pending ? (
          <BiometricCheckIn
            record={pending}
            reissue={attendanceApi.biometricChallenge}
            confirm={attendanceApi.confirmBiometric}
            onDone={() => {
              setPending(null);
              setMessage({ type: "success", text: "Attendance marked successfully." });
            }}
          />
        ) : (
          <CodeForm
            label="Session code" value={code} onChange={setCode} onSubmit={handleSubmit}
            submitting={isSubmitting} submitLabel="Mark Present" submittingLabel="Marking…"
          />
        )}
      </CheckInStack>
    </CheckInFrame>
  );
}
