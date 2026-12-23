import fs from "node:fs";
import path from "node:path";
import { expect, request as pwRequest, type APIRequestContext } from "@playwright/test";
import { API_URL, PASSWORD, phone } from "./env";
import { linkFor, mark } from "./mailbox";

// A fully staffed school, built through the API once per run (school.setup.ts)
// and shared by the feature specs, so each spec can start from "signed in as X".

export type Role = "founder" | "admin" | "facilitator" | "facilitator2" | "student" | "student2";
export interface Person { email: string; publicId: string; first: string; last: string }
export interface School {
  run: string; name: string; handle: string; institutionPublicId: string; password: string;
  people: Record<Role, Person>;
  cohort: string; cohortName: string; cohort2: string; cohort2Name: string;
  subject: string; subjectName: string; adminRole: string; inviteCode: string;
}

export const SCHOOL_FILE = path.join(__dirname, "..", ".school.json");

export function loadSchool(): School {
  return JSON.parse(fs.readFileSync(SCHOOL_FILE, "utf8"));
}

export async function call<T = any>(
  ctx: APIRequestContext, token: string | null, method: string, p: string, body?: unknown,
): Promise<{ status: number; body: T }> {
  const res = await ctx.fetch(`${API_URL}${p}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    data: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: any = text;
  try { parsed = text ? JSON.parse(text) : undefined; } catch { /* not JSON */ }
  return { status: res.status(), body: parsed };
}

// Same as call(), but the request must succeed.
export async function ok<T = any>(
  ctx: APIRequestContext, token: string | null, method: string, p: string, body?: unknown,
): Promise<T> {
  const r = await call<T>(ctx, token, method, p, body);
  expect(r.status, `${method} ${p} → ${r.status} ${JSON.stringify(r.body)?.slice(0, 300)}`).toBeLessThan(300);
  return r.body;
}

export async function login(ctx: APIRequestContext, email: string, password = PASSWORD) {
  return ok<{ accessToken: string; refreshToken: string; userPublicId: string }>(
    ctx, null, "POST", "/api/auth/login", { identifier: email, password });
}

export async function verifyEmail(ctx: APIRequestContext, email: string, since: number) {
  const link = await linkFor(email, "/verify-email", since);
  const token = new URL(link).searchParams.get("token")!;
  await ok(ctx, null, "POST", `/api/auth/verify-email?token=${encodeURIComponent(token)}`);
}

// Invites someone by email and accepts the emailed link as them.
export async function inviteAndAccept(
  ctx: APIRequestContext, inviterToken: string, who: { first: string; last: string; email: string },
  extra: Record<string, unknown>,
): Promise<string> {
  const since = mark();
  await ok(ctx, inviterToken, "POST", "/api/auth/staff-invites", {
    firstName: who.first, lastName: who.last, email: who.email, phoneNumber: phone(), ...extra,
  });
  const link = await linkFor(who.email, "/accept-invite", since);
  const token = new URL(link).searchParams.get("token")!;
  const auth = await ok(ctx, null, "POST", "/api/auth/accept-invite", { token, password: PASSWORD, consentGiven: true });
  return auth.userPublicId;
}

// Registers a student with a cohort code and verifies their email.
export async function registerStudent(
  ctx: APIRequestContext, code: string, who: { first: string; last: string; email: string },
): Promise<string> {
  const since = mark();
  const auth = await ok(ctx, null, "POST", "/api/auth/register", {
    inviteCode: code, firstName: who.first, lastName: who.last, email: who.email,
    phoneNumber: phone(), password: PASSWORD, consentGiven: true,
  });
  await verifyEmail(ctx, who.email, since);
  return auth.userPublicId;
}

export async function newApi(): Promise<APIRequestContext> {
  return pwRequest.newContext();
}

// A throwaway student in the shared school's first cohort, for tests that
// change or break an account (passwords, lockout, leaving).
let throwawaySeq = 0;
export async function throwawayStudent(
  ctx: APIRequestContext, school: School, opts: { verify?: boolean } = {},
): Promise<{ email: string; publicId: string; first: string; last: string; accessToken: string }> {
  throwawaySeq += 1;
  const who = { first: "Temi", last: `Throwaway${throwawaySeq}`,
    email: `throwaway-${school.run}-${Date.now().toString(36)}-${throwawaySeq}@cadence.test` };
  const since = mark();
  const auth = await ok(ctx, null, "POST", "/api/auth/register", {
    inviteCode: school.inviteCode, firstName: who.first, lastName: who.last, email: who.email,
    phoneNumber: phone(), password: PASSWORD, consentGiven: true,
  });
  if (opts.verify !== false) await verifyEmail(ctx, who.email, since);
  return { ...who, publicId: auth.userPublicId, accessToken: auth.accessToken };
}
