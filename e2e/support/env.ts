import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const API_URL = process.env.E2E_API_URL ?? "http://localhost:8080";

// With the backend's EMAIL_PROVIDER=log, every email (invite links, verification
// links) is written to the backend log instead of being sent. The tests read
// links from there, so point this at wherever the backend's output goes.
export const BACKEND_LOG =
  process.env.E2E_BACKEND_LOG ?? path.join(os.homedir(), ".local/share/cadence-local/backend.log");

// The seeded platform admin (PLATFORM_ADMIN_* in the backend's env). Read from
// the same env file the backend was started with, so no password lives in the repo.
export function platformAdmin(): { email: string; password: string } | null {
  const file = process.env.E2E_BACKEND_ENV ?? path.join(os.homedir(), ".local/share/cadence-local/backend.env");
  const fromEnv = { email: process.env.PLATFORM_ADMIN_EMAIL, password: process.env.PLATFORM_ADMIN_PASSWORD };
  if (fromEnv.email && fromEnv.password) return fromEnv as { email: string; password: string };
  if (!fs.existsSync(file)) return null;
  const vars = Object.fromEntries(
    fs.readFileSync(file, "utf8").split("\n").filter((l) => l.includes("="))
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
  );
  return vars.PLATFORM_ADMIN_EMAIL && vars.PLATFORM_ADMIN_PASSWORD
    ? { email: vars.PLATFORM_ADMIN_EMAIL, password: vars.PLATFORM_ADMIN_PASSWORD } : null;
}

// Unique per run so runs never collide and the database never needs resetting.
export const RUN = process.env.E2E_RUN ?? Date.now().toString(36);

// Meets the app's password rules (length, upper, lower, digit, symbol).
export const PASSWORD = `E2e-${RUN}-Pass!9`;

let phoneSeq = 0;
// A Nigerian mobile number that's unique for this run.
export function phone(): string {
  phoneSeq += 1;
  const digits = (Date.now() % 1e7).toString().padStart(7, "0").slice(0, 6) + phoneSeq;
  return "0803" + digits.padStart(7, "0").slice(-7);
}
