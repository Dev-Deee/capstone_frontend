// One place for how an attendance status reads, everywhere it's shown.
// PRESENT / LATE / ABSENT come from records (incl. manual overrides);
// PENDING_BIOMETRIC = code accepted, fingerprint / Face ID not yet confirmed
// (doesn't count as attendance); OPEN = class still running.
import { Badge, type Tone } from "@/components/ds";

const STATUS_STYLE: Record<string, [string, Tone]> = {
  PRESENT: ["Present", "success"],
  LATE: ["Late", "warning"],
  ABSENT: ["Absent", "neutral"],
  PENDING_BIOMETRIC: ["Awaiting biometric", "warning"],
  OPEN: ["Open now", "accent"],
};

export function countsAsAttended(status: string) {
  return status === "PRESENT" || status === "LATE";
}

export default function AttendanceStatusBadge({ status }: { status: string }) {
  const [label, tone] = STATUS_STYLE[status] ?? [status, "neutral" as Tone];
  return <Badge tone={tone} dot>{label}</Badge>;
}
