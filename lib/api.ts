const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

// --- Token storage ---
// Deliberately localStorage, not httpOnly cookies — this is a demo/test
// frontend, not a hardened production app. A real production build would
// move to httpOnly cookies to protect against XSS token theft; noted here
// rather than silently implied to be production-grade.
export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("cadence_access_token");
}

export function setTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem("cadence_access_token", accessToken);
  localStorage.setItem("cadence_refresh_token", refreshToken);
}

export function clearTokens() {
  localStorage.removeItem("cadence_access_token");
  localStorage.removeItem("cadence_refresh_token");
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("cadence_refresh_token");
}

// --- Consent required (403 {"code":"CONSENT_REQUIRED"}) ---
async function isConsentRequired(res: Response): Promise<boolean> {
  try {
    return (await res.clone().json())?.code === "CONSENT_REQUIRED";
  } catch {
    return false;
  }
}

function goToConsent() {
  if (typeof window === "undefined" || window.location.pathname === "/consent") return;
  const here = window.location.pathname + window.location.search;
  window.location.href = `/consent?next=${encodeURIComponent(here)}`;
}

// --- Core request wrapper ---
async function request<T>(
    path: string,
    options: RequestInit = {},
    auth: boolean = true
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (auth) {
    const token = getAccessToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  let res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  // The account must agree to the privacy notice first (a newer version, a
  // withdrawal, or an account that was never asked). Refreshing won't help:
  // send them to the consent screen, then back to where they were.
  if (res.status === 403 && auth && (await isConsentRequired(res))) {
    goToConsent();
    throw new Error("Please review and agree to the privacy notice to continue.");
  }

  if ((res.status === 401 || res.status === 403) && auth) {
    // Access token likely expired — try refreshing once before giving up.
    const refreshToken = getRefreshToken();
    if (refreshToken) {
      try {
        const refreshRes = await fetch(`${API_BASE}/api/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        if (refreshRes.ok) {
          const refreshed = await refreshRes.json();
          setTokens(refreshed.accessToken, refreshed.refreshToken);
          // Retry the original request with the new token.
          headers["Authorization"] = `Bearer ${refreshed.accessToken}`;
          res = await fetch(`${API_BASE}${path}`, { ...options, headers });
        } else {
          clearTokens();
          if (typeof window !== "undefined") window.location.href = "/login";
          throw new Error("Session expired");
        }
      } catch {
        clearTokens();
        if (typeof window !== "undefined") window.location.href = "/login";
        throw new Error("Session expired");
      }
    } else {
      clearTokens();
      if (typeof window !== "undefined") window.location.href = "/login";
      throw new Error("Session expired");
    }
  }

  if (!res.ok) {
    let message = `Request failed: ${res.status}`;
    try {
      const body = await res.json();
      message = body.message || body.error || message;
    } catch {}
    throw new Error(message);
  }

  if (res.status === 204 || res.status === 201) {
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }
  return res.json();
}

// --- Auth ---
export interface AuthResponse {
  userPublicId: string;
  accessToken: string;
  refreshToken: string;
  roles: string[];
  // Multi-tenant: the institution this session acts in (null only for a
  // platform admin outside any institution).
  institutionPublicId: string | null;
  institutionName: string | null;
  institutionHandle: string | null;
  platformAdmin: boolean;
  // True when the account must (re)agree to the privacy notice before using Cadence.
  consentRequired?: boolean;
}

export interface MembershipSummary {
  institutionPublicId: string;
  institutionName: string;
  institutionHandle: string;
  roles: string[];
  active: boolean;
  current: boolean;
}

export const authApi = {
  adminChangeEmail: (targetUserPublicId: string, newEmail: string, reason: string) =>
    request<void>(`/api/auth/${targetUserPublicId}/email`, { method: "PATCH", body: JSON.stringify({ newEmail, reason }) }),
  login: (identifier: string, password: string) =>
    request<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier, password }),
    }, false),

  register: (data: {
    inviteCode: string; firstName: string; middleName?: string; lastName: string;
    email: string; phoneNumber: string; institutionStudentId?: string;
    password: string; consentGiven: boolean;
  }) =>
    request<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    }, false),

  switchInstitution: (institutionPublicId: string) =>
    request<AuthResponse>("/api/auth/switch-institution", {
      method: "POST", body: JSON.stringify({ institutionPublicId }),
    }),
  // Brand-new invitee: sets a password, creates the account + membership, signs in.
  acceptInvite: (token: string, password: string, consentGiven: boolean, consentVersion?: string) =>
    request<AuthResponse>("/api/auth/accept-invite", {
      method: "POST",
      body: JSON.stringify({ token, password, consentGiven, consentVersion }),
    }, false),

  logout: () =>
    request<void>("/api/auth/logout", {
      method: "POST",
      body: JSON.stringify(getRefreshToken()),
    }),

  verifyEmail: (token: string) =>
    request<void>(`/api/auth/verify-email?token=${encodeURIComponent(token)}`, {
      method: "POST",
    }, false),

  getDevices: () => request<any[]>("/api/auth/devices"),
  forgotPassword: (email: string) =>
    request<void>("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) }, false),
  resetPassword: (token: string, newPassword: string) =>
    request<void>("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ token, newPassword }) }, false),
  sendEmailCode: (email: string) =>
    request<void>("/api/auth/send-email-code", { method: "POST", body: JSON.stringify({ email }) }, false),
  verifyEmailCode: (email: string, code: string) =>
    request<void>("/api/auth/verify-email-code", { method: "POST", body: JSON.stringify({ email, code }) }, false),
  sendPhoneOtp: () =>
    request<void>("/api/auth/send-phone-otp", { method: "POST" }),
  verifyPhoneOtp: (code: string) =>
    request<void>("/api/auth/verify-phone-otp", { method: "POST", body: JSON.stringify({ code }) }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>("/api/auth/change-password", { method: "POST", body: JSON.stringify({ currentPassword, newPassword }) }),
  revokeDevice: (publicId: string) =>
    request<void>(`/api/auth/devices/${publicId}`, { method: "DELETE" }),
};

// --- Users ---
export const userApi = {
  getAll: () => request<any[]>("/api/users"),
  getOne: (publicId: string) => request<any>(`/api/users/${publicId}`),
  update: (publicId: string, data: {
    firstName: string; middleName?: string; lastName: string; phoneNumber?: string; institutionStudentId?: string;
  }) => request<any>(`/api/users/${publicId}`, { method: "PATCH", body: JSON.stringify(data) }),
  activate: (publicId: string) => request<any>(`/api/users/${publicId}/activate`, { method: "PATCH" }),
  deactivate: (publicId: string) => request<any>(`/api/users/${publicId}/deactivate`, { method: "PATCH" }),
  remove: (publicId: string) => request<void>(`/api/users/${publicId}`, { method: "DELETE" }),
  getMyStudents: () => request<any[]>("/api/users/my-students"),
  getFacilitators: () => request<any[]>("/api/users/facilitators"),
  getMe: () => request<any>("/api/users/me"),
  updateRoles: (publicId: string, roles: string[]) =>
    request<any>(`/api/users/${publicId}/roles`, { method: "PUT", body: JSON.stringify({ roles }) }),
  leaveInstitution: () => request<void>("/api/users/me/leave-institution", { method: "POST" }),
  // Needs the password again; afterwards every session is signed out.
  deleteMe: (password: string) =>
    request<void>("/api/users/me", { method: "DELETE", body: JSON.stringify({ password }) }),
  uploadProfileImage: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    const token = getAccessToken();
    return fetch(`${API_BASE}/api/users/me/profile-image`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    }).then((res) => {
      if (!res.ok) throw new Error("Upload failed");
      return res.json();
    });
  },
};

// --- Institutions ---
export const institutionApi = {
  // Platform admins only — every tenant.
  getAll: () => request<any[]>("/api/institutions"),
  getOne: (publicId: string) => request<any>(`/api/institutions/${publicId}`),
  current: () => request<any>("/api/institutions/current"),
  mine: () => request<MembershipSummary[]>("/api/institutions/mine"),
  // A signed-in user founds another institution (session switches into it).
  found: (data: { name: string; handle: string }) =>
    request<AuthResponse>("/api/institutions", { method: "POST", body: JSON.stringify(data) }),
  // Public self-serve sign-up: new person + new institution.
  signup: (data: {
    institutionName: string; handle: string; firstName: string; lastName: string;
    email: string; phoneNumber: string; password: string; consentGiven: boolean;
  }) => request<AuthResponse>("/api/institutions/signup", { method: "POST", body: JSON.stringify(data) }, false),
  handleAvailability: (handle: string) =>
    request<{ handle: string; available: boolean; reason: string | null; suggestion: string | null }>(
      `/api/institutions/handle-availability?handle=${encodeURIComponent(handle)}`, {}, false),
};

export const inviteApi = {
  // Public: what the invite is for and whether the invitee already has an account.
  preview: (token: string) => request<{
    institutionName: string; institutionHandle: string; role: string; email: string;
    firstName: string | null; accountExists: boolean;
  }>(`/api/invites/${encodeURIComponent(token)}`, {}, false),
  // Existing account, signed in as the invited email.
  acceptAsMember: (token: string) =>
    request<AuthResponse>("/api/invites/accept", { method: "POST", body: JSON.stringify({ token }) }),
};

// --- Cohorts ---
export const cohortApi = {
  create: (data: { name: string; startDate: string; endDate: string }) =>
      request<any>("/api/cohorts", { method: "POST", body: JSON.stringify(data) }),
  update: (publicId: string, data: { name: string }) =>
      request<any>(`/api/cohorts/${publicId}`, { method: "PATCH", body: JSON.stringify(data) }),
  getAll: () => request<any[]>("/api/cohorts"),
  getOne: (publicId: string) => request<any>(`/api/cohorts/${publicId}`),
  createInviteCode: (data: { cohortPublicId: string; maxUses?: number; expiresInDays?: number }) =>
      request<any>("/api/cohorts/invite-codes", { method: "POST", body: JSON.stringify(data) }),
  // Add a student to a cohort; they keep any other cohorts they're in.
  enrollStudent: (cohortPublicId: string, studentPublicId: string) =>
      request<any>(`/api/cohorts/${cohortPublicId}/enrollments`, { method: "POST", body: JSON.stringify({ studentPublicId }) }),
  // Move a student from one cohort to another; only those two change.
  moveStudent: (fromCohortPublicId: string, studentPublicId: string, toCohortPublicId: string) =>
      request<any>(`/api/cohorts/${fromCohortPublicId}/enrollments/${studentPublicId}/move`,
          { method: "POST", body: JSON.stringify({ toCohortPublicId }) }),
  listInviteCodes: (cohortPublicId: string) => request<Array<{
    publicId: string; code: string; cohortPublicId: string; expiresAt: string | null;
    maxUses: number; useCount: number; valid: boolean; createdAt: string;
  }>>(`/api/cohorts/${cohortPublicId}/invite-codes`),
  sendInviteCode: (inviteCodePublicId: string, data: { emails: string[]; phoneNumbers: string[] }) =>
      // skipped: addresses or numbers of people who withdrew consent (not sent).
      request<{ emailsSent: number; smsSent: number; skipped: number }>(
        `/api/cohorts/invite-codes/${inviteCodePublicId}/send`, { method: "POST", body: JSON.stringify(data) }),
  join: (inviteCode: string) =>
      request<any>("/api/cohorts/join", { method: "POST", body: JSON.stringify({ inviteCode }) }),
};

// --- Subjects ---
export const subjectApi = {
  create: (data: { name: string; description?: string }) =>
      request<any>("/api/subjects", { method: "POST", body: JSON.stringify(data) }),
  update: (publicId: string, data: { name: string }) =>
      request<any>(`/api/subjects/${publicId}`, { method: "PATCH", body: JSON.stringify(data) }),
  getAll: () => request<any[]>("/api/subjects"),
};;

// --- Facilitator Assignments ---
export const facilitatorCohortApi = {
  assign: (data: { facilitatorPublicId: string; cohortPublicId: string; subjectPublicId: string }) =>
    request<any>("/api/facilitator-cohorts", { method: "POST", body: JSON.stringify(data) }),
  getMine: () => request<any[]>("/api/facilitator-cohorts/me"),
};

// --- Admin Roles ---
export const adminRoleApi = {
  update: (publicId: string, data: any) =>
    request<any>(`/api/admin-roles/${publicId}`, { method: "PATCH", body: JSON.stringify(data) }),
  getAll: () => request<any[]>("/api/admin-roles"),
  create: (data: { name: string; description?: string; permissions: string[] }) =>
    request<any>("/api/admin-roles", { method: "POST", body: JSON.stringify(data) }),
  assign: (data: { userPublicId: string; adminRolePublicId: string; cohortPublicId?: string }) =>
    request<void>("/api/admin-roles/assign", { method: "POST", body: JSON.stringify(data) }),
};

// --- Staff Invites ---
export const staffInviteApi = {
  create: (data: {
    // Names and phone are only needed when the invitee has no Cadence account yet.
    firstName?: string; middleName?: string; lastName?: string; email: string;
    phoneNumber?: string; targetRole: "STUDENT" | "FACILITATOR" | "ADMIN" | "SUPER_ADMIN";
    adminRolePublicId?: string; cohortPublicId?: string;
  }) => request<void>("/api/auth/staff-invites", { method: "POST", body: JSON.stringify(data) }),
};

// --- Class Sessions & Attendance (Tier 2) ---
export const sessionApi = {
  open: (data: { cohortPublicId: string; subjectPublicId: string; expiryMinutes: number }) =>
    request<any>("/api/sessions", { method: "POST", body: JSON.stringify(data) }),
  close: (publicId: string) =>
    request<any>(`/api/sessions/${publicId}/close`, { method: "PATCH" }),
  getByQrToken: (qrToken: string) =>
    request<{ sessionPublicId: string; cohortName: string; subjectName: string; isOpen: boolean }>(
      `/api/sessions/qr/${qrToken}`, {}, false
    ),
  getCurrentCode: (publicId: string) =>
    request<{ code: string; secondsRemaining: number }>(`/api/sessions/${publicId}/current-code`),
  list: (cohortPublicId: string, subjectPublicId: string) =>
    request<any[]>(`/api/sessions?cohortPublicId=${cohortPublicId}&subjectPublicId=${subjectPublicId}`),
  getAttendance: (publicId: string) =>
    request<any[]>(`/api/sessions/${publicId}/attendance`),
  overrideAttendance: (publicId: string, studentPublicId: string, body: OverrideRequest) =>
    request<any>(`/api/sessions/${publicId}/attendance/${studentPublicId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
};

// A check-in: when status is PENDING_BIOMETRIC, `biometric` carries the
// challenge for the fingerprint / Face ID step (PRD Section 6.12).
export interface BiometricChallenge { challenge: string; rpId: string; credentialIds: string[] }
export interface CheckInRecord { publicId: string; status: string; biometric: BiometricChallenge | null }
export interface CheckInAssertion { credentialId: string; authenticatorData: string; clientDataJSON: string; signature: string }
export interface OverrideRequest { status: string; reason: string }

export const attendanceApi = {
  mark: (sessionCode: string) =>
    request<CheckInRecord>("/api/attendance", { method: "POST", body: JSON.stringify({ sessionCode }) }),
  biometricChallenge: (recordPublicId: string) =>
    request<BiometricChallenge>(`/api/attendance/${recordPublicId}/biometric/challenge`, { method: "POST" }),
  confirmBiometric: (recordPublicId: string, assertion: CheckInAssertion) =>
    request<CheckInRecord>(`/api/attendance/${recordPublicId}/biometric`, {
      method: "POST",
      body: JSON.stringify(assertion),
    }),
};

export const studentAttendanceApi = {
  // cohortPublicId: one of the student's cohorts; left out, all of them here.
  getSummary: (cohortPublicId?: string) => request<{
    totalDays: number; daysPresent: number; daysAbsent: number;
    percentPresent: number; cohortName: string;
  }>(withCohort("/api/resumption-attendance/me/summary", cohortPublicId)),
  getHistory: (cohortPublicId?: string) => request<Array<{
    sessionPublicId: string; date: string; status: string; checkedInAt: string | null;
  }>>(withCohort("/api/resumption-attendance/me/history", cohortPublicId)),
  getClassHistory: (cohortPublicId?: string) => request<Array<{
    sessionPublicId: string; date: string; subjectName: string; status: string; markedAt: string | null;
  }>>(withCohort("/api/students/me/session-attendance-history", cohortPublicId)),
};

function withCohort(path: string, cohortPublicId?: string) {
  return cohortPublicId ? `${path}?cohortPublicId=${encodeURIComponent(cohortPublicId)}` : path;
}

// --- Resumption Sessions & Attendance (Tier 1) ---
export const resumptionApi = {
  open: (data: { cohortPublicId: string; expiryMinutes: number }) =>
    request<any>("/api/resumption-sessions", { method: "POST", body: JSON.stringify(data) }),
  getToday: () => request<any[]>("/api/resumption-sessions/today"),
  getTodayMine: () => request<any[]>("/api/resumption-sessions/today/mine"),
  getByQrToken: (qrToken: string) =>
    request<{ resumptionSessionPublicId: string; cohortName: string; isOpen: boolean }>(
      `/api/resumption-sessions/qr/${qrToken}`, {}, false
    ),
  regenerate: (publicId: string) =>
    request<any>(`/api/resumption-sessions/${publicId}/regenerate`, { method: "PATCH" }),
  close: (publicId: string) =>
    request<any>(`/api/resumption-sessions/${publicId}/close`, { method: "PATCH" }),
  adjustWindow: (publicId: string, newExpiresAt: string) =>
    request<any>(`/api/resumption-sessions/${publicId}/adjust-window`, {
      method: "PATCH",
      body: JSON.stringify({ newExpiresAt }),
    }),
  markAttendance: (resumptionCode: string) =>
    request<CheckInRecord>("/api/resumption-attendance", {
      method: "POST",
      body: JSON.stringify({ resumptionCode }),
    }),
  biometricChallenge: (recordPublicId: string) =>
    request<BiometricChallenge>(`/api/resumption-attendance/${recordPublicId}/biometric/challenge`, { method: "POST" }),
  confirmBiometric: (recordPublicId: string, assertion: CheckInAssertion) =>
    request<CheckInRecord>(`/api/resumption-attendance/${recordPublicId}/biometric`, {
      method: "POST",
      body: JSON.stringify(assertion),
    }),
  getCurrentCode: (publicId: string) =>
    request<{ code: string; secondsRemaining: number }>(`/api/resumption-sessions/${publicId}/current-code`),
  listByCohort: (cohortPublicId: string) =>
    request<any[]>(`/api/resumption-sessions?cohortPublicId=${cohortPublicId}`),
  getAttendance: (publicId: string) =>
    request<any[]>(`/api/resumption-sessions/${publicId}/attendance`),
  overrideAttendance: (publicId: string, studentPublicId: string, body: OverrideRequest) =>
    request<any>(`/api/resumption-sessions/${publicId}/attendance/${studentPublicId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
};

// --- Admin Attendance Reporting ---
// Analytics dashboard — over the cohorts the caller may see (VIEW_INSTITUTION_ANALYTICS).
export interface InstitutionAnalytics {
  days: number;
  cohortCount: number;
  studentCount: number;
  resumptionRatePercent: number | null;
  classRatePercent: number | null;
  today: { expected: number; present: number; late: number; pendingBiometric: number; openSessions: number };
  split: { present: number; late: number; absent: number; pendingBiometric: number };
  trend: Array<{ date: string; resumptionRatePercent: number | null; classRatePercent: number | null }>;
}

export interface StudentAttendanceDetail {
  cohortPublicId: string | null;
  cohortName: string | null;
  resumption: Array<{ sessionPublicId: string; date: string; status: string; checkedInAt: string | null }>;
  classes: Array<{ sessionPublicId: string; date: string; subjectName: string; status: string; markedAt: string | null }>;
}

export interface FacilitatorCohortAnalytics {
  cohortPublicId: string;
  cohortName: string;
  days: number;
  attendance: InstitutionAnalytics;
  pendingExtensions: number;
  assignments: Array<{
    publicId: string; title: string; subjectName: string; status: string; deadline: string;
    total: number; onTime: number; late: number; reviewed: number; missing: number; notYet: number;
  }>;
  students: Array<{
    publicId: string; name: string; resumptionRatePercent: number | null; classRatePercent: number | null;
    handedIn: number; late: number; missing: number;
  }>;
}

export const facilitatorAnalyticsApi = {
  get: (cohortPublicId: string, days: number) =>
    request<FacilitatorCohortAnalytics>(`/api/facilitator/analytics?cohortPublicId=${cohortPublicId}&days=${days}`),
};

export const analyticsApi = {
  get: (days: number) => request<InstitutionAnalytics>(`/api/admin/analytics?days=${days}`),
  student: (publicId: string) => request<StudentAttendanceDetail>(`/api/admin/analytics/students/${publicId}`),
};

export const adminAttendanceApi = {
  getAllCohorts: () => request<Array<{
    cohortPublicId: string; cohortName: string; studentCount: number; averageRatePercent: number;
  }>>("/api/admin/attendance/cohorts"),
  getCohortSummary: (cohortPublicId: string) => request<Array<{
    studentPublicId: string; studentName: string; totalDays: number; present: number; absent: number; ratePercent: number;
  }>>(`/api/admin/attendance/cohorts/${cohortPublicId}/summary`),
};

// --- At-risk attendance flags (PRD 13.3, 14; backend B1) ---
// Staff only: students never see their flags. Subject fields are null for a
// cohort-wide pattern. stillPresent is false once the nightly run no longer
// finds the pattern; the flag stays until someone resolves it.
export type AtRiskStatus = "OPEN" | "ACKNOWLEDGED" | "RESOLVED";
export type AtRiskType = "LOW_ATTENDANCE" | "CONSECUTIVE_ABSENCES" | "SEVERAL_SUBJECTS" | "LOW_DAILY_CHECK_IN";
export interface AtRiskFlag {
  publicId: string;
  studentPublicId: string;
  studentName: string;
  cohortPublicId: string;
  cohortName: string;
  subjectPublicId: string | null;
  subjectName: string | null;
  flagType: AtRiskType;
  summary: string;
  metrics: string;
  status: AtRiskStatus;
  stillPresent: boolean;
  detectedAt: string;
  lastCheckedAt: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  note: string | null;
}
export const atRiskApi = {
  list: () => request<AtRiskFlag[]>("/api/attendance/at-risk-flags"),
  get: (publicId: string) => request<AtRiskFlag>(`/api/attendance/at-risk-flags/${publicId}`),
  acknowledge: (publicId: string) =>
    request<AtRiskFlag>(`/api/attendance/at-risk-flags/${publicId}/acknowledge`, { method: "POST" }),
  resolve: (publicId: string, note: string) =>
    request<AtRiskFlag>(`/api/attendance/at-risk-flags/${publicId}/resolve`,
      { method: "POST", body: JSON.stringify({ note: note.trim() || null }) }),
};

// --- Assignments ---
export const assignmentApi = {
  create: (data: {
    cohortPublicId: string; subjectPublicId: string;
    title: string; description: string; deadline: string;
    maxResubmissions?: number;
    gradingType?: GradingType; maxMarks?: number;
  }) =>
    request<any>("/api/assignments", { method: "POST", body: JSON.stringify(data) }),
  publish: (publicId: string) =>
    request<any>(`/api/assignments/${publicId}/publish`, { method: "PATCH" }),
  close: (publicId: string) =>
    request<any>(`/api/assignments/${publicId}/close`, { method: "PATCH" }),
  getForCohort: (cohortPublicId: string) =>
    request<any[]>(`/api/assignments/cohort/${cohortPublicId}`),
  getOne: (publicId: string) =>
    request<any>(`/api/assignments/${publicId}`),
  // Publish later: an ISO local date-time, or null to clear the schedule.
  schedule: (publicId: string, publishAt: string | null) =>
    request<any>(`/api/assignments/${publicId}/schedule`, { method: "PATCH", body: JSON.stringify({ publishAt }) }),
  attach: async (publicId: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    const token = getAccessToken();
    const res = await fetch(`${API_BASE}/api/assignments/${publicId}/attachment`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    if (!res.ok) {
      let message = res.status === 413 ? "That file is too large (5 MB max)" : "Upload failed";
      try { message = (await res.json()).message || message; } catch {}
      throw new Error(message);
    }
    return res.json();
  },
  removeAttachment: (publicId: string) =>
    request<any>(`/api/assignments/${publicId}/attachment`, { method: "DELETE" }),
};

// --- Submissions ---
// The submit endpoint takes form data for links and files alike.
async function submitForm(submissionPublicId: string, formData: FormData) {
  const token = getAccessToken();
  const res = await fetch(`${API_BASE}/api/submissions/${submissionPublicId}/submit`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    let message = res.status === 413 ? "That file is too large" : "Submission failed";
    try { message = (await res.json()).message || message; } catch {}
    throw new Error(message);
  }
  return res.json();
}

export const submissionApi = {
  submitLink: (submissionPublicId: string, linkUrl: string) => {
    const formData = new FormData();
    formData.append("submissionType", "LINK");
    formData.append("linkUrl", linkUrl);
    return submitForm(submissionPublicId, formData);
  },
  submitFile: (submissionPublicId: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("submissionType", "FILE");
    return submitForm(submissionPublicId, formData);
  },
  getMine: (cohortPublicId?: string) => request<any[]>(withCohort("/api/submissions/mine", cohortPublicId)),
};

// --- Review & grading ---
export type GradingType = "MARKS" | "PERCENTAGE" | "PASS_FAIL" | "FEEDBACK_ONLY";
export type SubmissionStatus = "PENDING" | "SUBMITTED" | "LATE_SUBMITTED" | "MISSING" | "REVIEWED" | "REDO_REQUESTED";

export interface ReviewAttempt {
  attemptNumber: number; submittedAt: string | null; submissionType: "LINK" | "FILE" | null;
  linkUrl: string | null; fileUrl: string | null; decision: "ACCEPT" | "REDO";
  score: number | null; passed: boolean | null; feedback: string | null;
  reviewedByName: string; reviewedAt: string;
}

export interface ReviewRow {
  publicId: string; studentPublicId: string; studentName: string; studentEmail: string;
  status: SubmissionStatus; submissionType: "LINK" | "FILE" | null;
  linkUrl: string | null; fileUrl: string | null; submittedAt: string | null; late: boolean;
  effectiveDeadline: string; resubmissionCount: number; attemptsAllowed: number;
  score: number | null; passed: boolean | null; feedback: string | null;
  reviewedAt: string | null; reviewedByName: string | null; redoDueAt: string | null;
  attempts: ReviewAttempt[];
}

// One assignment in the institution-wide review list (SUPER_ADMIN only).
export interface AssignmentOverviewRow {
  publicId: string; title: string; status: "DRAFT" | "OPEN" | "PUBLISHED" | "CLOSED";
  deadline: string; publishAt: string | null;
  cohortPublicId: string; cohortName: string;
  subjectPublicId: string; subjectName: string;
  facilitatorPublicId: string; facilitatorName: string;
  waiting: number; gradesReleasedAt: string | null;
}

export const reviewApi = {
  // Every assignment in the institution with its waiting-for-review count (SUPER_ADMIN).
  overview: () => request<AssignmentOverviewRow[]>("/api/assignments/review-overview"),
  list: (assignmentPublicId: string) =>
    request<ReviewRow[]>(`/api/assignments/${assignmentPublicId}/submissions`),
  review: (submissionPublicId: string, body: {
    decision: "ACCEPT" | "REDO"; score?: number | null; passed?: boolean | null; feedback?: string; redoDueAt?: string;
  }) => request<ReviewRow>(`/api/submissions/${submissionPublicId}/review`, { method: "POST", body: JSON.stringify(body) }),
  regrade: (submissionPublicId: string, body: { score?: number | null; passed?: boolean | null; feedback?: string; reason: string }) =>
    request<ReviewRow>(`/api/submissions/${submissionPublicId}/grade`, { method: "PATCH", body: JSON.stringify(body) }),
  extendRedo: (submissionPublicId: string, body: { redoDueAt?: string; grantExtraAttempt?: boolean }) =>
    request<ReviewRow>(`/api/submissions/${submissionPublicId}/redo-extension`, { method: "POST", body: JSON.stringify(body) }),
  releaseGrades: (assignmentPublicId: string) =>
    request<any>(`/api/assignments/${assignmentPublicId}/release-grades`, { method: "POST" }),
  waitingCount: () => request<{ waiting: number }>("/api/submissions/waiting-count"),
};

// --- Courses ---
export interface CourseMaterial {
  publicId: string; title: string; note: string | null; kind: "FILE" | "LINK"; url: string;
  fileName: string | null; contentType: string | null; sizeBytes: number | null; position: number;
}
export interface CourseSection { publicId: string; title: string; position: number; materials: CourseMaterial[] }
export interface Course {
  publicId: string; title: string; description: string | null;
  subjectPublicId: string | null; subjectName: string | null;
  allStudents: boolean; cohorts: { publicId: string; name: string }[];
  status: "DRAFT" | "PUBLISHED"; publishAt: string | null; publishedAt: string | null;
  createdByName: string; createdAt: string; canEdit: boolean; materialCount: number;
  sections: CourseSection[];
}
export interface CourseInput {
  title: string; description?: string; subjectPublicId?: string; allStudents: boolean; cohortPublicIds: string[];
}

export const courseApi = {
  manageable: () => request<Course[]>("/api/courses/manage"),
  mine: () => request<Course[]>("/api/courses/mine"),
  get: (publicId: string) => request<Course>(`/api/courses/${publicId}`),
  create: (data: CourseInput) => request<Course>("/api/courses", { method: "POST", body: JSON.stringify(data) }),
  update: (publicId: string, data: CourseInput) =>
    request<Course>(`/api/courses/${publicId}`, { method: "PUT", body: JSON.stringify(data) }),
  remove: (publicId: string) => request<void>(`/api/courses/${publicId}`, { method: "DELETE" }),
  publish: (publicId: string) => request<Course>(`/api/courses/${publicId}/publish`, { method: "POST" }),
  unpublish: (publicId: string) => request<Course>(`/api/courses/${publicId}/unpublish`, { method: "POST" }),
  schedule: (publicId: string, publishAt: string | null) =>
    request<Course>(`/api/courses/${publicId}/schedule`, { method: "PATCH", body: JSON.stringify({ publishAt }) }),
  addSection: (coursePublicId: string, title: string) =>
    request<Course>(`/api/courses/${coursePublicId}/sections`, { method: "POST", body: JSON.stringify({ title }) }),
  renameSection: (sectionPublicId: string, title: string) =>
    request<Course>(`/api/course-sections/${sectionPublicId}`, { method: "PATCH", body: JSON.stringify({ title }) }),
  removeSection: (sectionPublicId: string) => request<Course>(`/api/course-sections/${sectionPublicId}`, { method: "DELETE" }),
  moveSection: (sectionPublicId: string, direction: "UP" | "DOWN") =>
    request<Course>(`/api/course-sections/${sectionPublicId}/move`, { method: "POST", body: JSON.stringify({ direction }) }),
  addLink: (sectionPublicId: string, data: { title: string; url: string; note?: string }) =>
    request<Course>(`/api/course-sections/${sectionPublicId}/links`, { method: "POST", body: JSON.stringify(data) }),
  addFile: async (sectionPublicId: string, file: File, title?: string, note?: string): Promise<Course> => {
    const formData = new FormData();
    formData.append("file", file);
    if (title) formData.append("title", title);
    if (note) formData.append("note", note);
    const token = getAccessToken();
    const res = await fetch(`${API_BASE}/api/course-sections/${sectionPublicId}/files`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    if (!res.ok) {
      let message = res.status === 413 ? "That file is too large (100 MB max)" : "Upload failed";
      try { message = (await res.json()).message || message; } catch {}
      throw new Error(message);
    }
    return res.json();
  },
  updateMaterial: (materialPublicId: string, data: { title: string; note?: string }) =>
    request<Course>(`/api/course-materials/${materialPublicId}`, { method: "PATCH", body: JSON.stringify(data) }),
  removeMaterial: (materialPublicId: string) => request<Course>(`/api/course-materials/${materialPublicId}`, { method: "DELETE" }),
  moveMaterial: (materialPublicId: string, direction: "UP" | "DOWN") =>
    request<Course>(`/api/course-materials/${materialPublicId}/move`, { method: "POST", body: JSON.stringify({ direction }) }),
};

// --- Extension Requests ---
export const extensionRequestApi = {
  create: (submissionPublicId: string, data: { requestedNewDeadline: string; reason: string }) =>
      request<any>(`/api/submissions/${submissionPublicId}/extension-requests`, {
        method: "POST", body: JSON.stringify(data),
      }),
  getPending: () => request<any[]>("/api/extension-requests/pending"),
  review: (publicId: string, approve: boolean, reviewNote: string) =>
      request<any>(`/api/extension-requests/${publicId}/review`, {
        method: "PATCH", body: JSON.stringify({ approve, reviewNote }),
      }),
};

// --- Notifications (polled; scoped to the current institution) ---
export interface AppNotification {
  publicId: string;
  type: string;
  title: string;
  body: string;
  linkRoute: string | null;
  linkPublicId: string | null;
  read: boolean;
  createdAt: string;
}

export const notificationApi = {
  list: (page = 0, size = 20) =>
    request<{ items: AppNotification[]; page: number; size: number; total: number; hasMore: boolean }>(
      `/api/notifications?page=${page}&size=${size}`),
  unreadCount: () => request<{ count: number }>("/api/notifications/unread-count"),
  markRead: (publicId: string) => request<AppNotification>(`/api/notifications/${publicId}/read`, { method: "PATCH" }),
  markAllRead: () => request<{ updated: number }>("/api/notifications/read-all", { method: "POST" }),
};

// --- Web Push (installed-app notifications) ---
export const pushApi = {
  // enabled=false when the server has no VAPID keys configured.
  publicKey: () => request<{ enabled: boolean; publicKey: string | null }>("/api/push/public-key"),
  subscribe: (subscription: PushSubscriptionJSON) =>
    request<{ publicId: string; createdAt: string }>("/api/push/subscriptions", {
      method: "POST",
      body: JSON.stringify(subscription),
    }),
  unsubscribe: (endpoint: string) =>
    request<void>("/api/push/subscriptions", { method: "DELETE", body: JSON.stringify({ endpoint }) }),
};

// --- Messages (1:1, polled; scoped to the current institution) ---
export interface PersonRef { publicId: string; name: string; roles: string[]; profileImageUrl: string | null }
export interface Conversation {
  publicId: string; other: PersonRef; lastMessagePreview: string | null; lastMessageAt: string | null;
  lastMessageFromMe: boolean; unreadCount: number; canSend: boolean;
}
export interface ChatMessage {
  publicId: string; senderPublicId: string; senderName: string; mine: boolean; body: string; createdAt: string;
}
export interface MessagePage { items: ChatMessage[]; hasMore: boolean }

export const messageApi = {
  conversations: () => request<Conversation[]>("/api/conversations"),
  unreadCount: () => request<{ count: number }>("/api/conversations/unread-count"),
  contacts: (q = "") => request<PersonRef[]>(`/api/conversations/contacts?q=${encodeURIComponent(q)}`),
  start: (userPublicId: string) =>
    request<Conversation>("/api/conversations", { method: "POST", body: JSON.stringify({ userPublicId }) }),
  get: (publicId: string) => request<Conversation>(`/api/conversations/${publicId}`),
  messages: (publicId: string, opts: { before?: string; after?: string; size?: number } = {}) => {
    const qs = new URLSearchParams();
    if (opts.before) qs.set("before", opts.before);
    if (opts.after) qs.set("after", opts.after);
    qs.set("size", String(opts.size ?? 30));
    return request<MessagePage>(`/api/conversations/${publicId}/messages?${qs}`);
  },
  send: (publicId: string, body: string) =>
    request<ChatMessage>(`/api/conversations/${publicId}/messages`, { method: "POST", body: JSON.stringify({ body }) }),
  markRead: (publicId: string) => request<Conversation>(`/api/conversations/${publicId}/read`, { method: "POST" }),
};

// --- Announcements (staff → cohorts; students read) ---
export interface Announcement {
  publicId: string; title: string; body: string; authorName: string; authorPublicId: string;
  cohorts: { publicId: string; name: string }[]; createdAt: string; canDelete: boolean;
}
export interface AnnouncementPage { items: Announcement[]; page: number; size: number; total: number; hasMore: boolean }

export const announcementApi = {
  feed: (page = 0, size = 20) => request<AnnouncementPage>(`/api/announcements/mine?page=${page}&size=${size}`),
  sent: (page = 0, size = 20) => request<AnnouncementPage>(`/api/announcements/sent?page=${page}&size=${size}`),
  audiences: () => request<{ publicId: string; name: string }[]>("/api/announcements/audiences"),
  post: (data: { title: string; body: string; cohortPublicIds: string[] }) =>
    request<Announcement>("/api/announcements", { method: "POST", body: JSON.stringify(data) }),
  remove: (publicId: string) => request<void>(`/api/announcements/${publicId}`, { method: "DELETE" }),
};

// --- Platform console (platform admins only) ---
export interface PlatformOverview {
  institutions: number; active: number; pending: number; suspended: number;
  newLast30Days: number; users: number; memberships: number;
}
export interface PlatformInstitution {
  publicId: string; name: string; handle: string; status: "ACTIVE" | "PENDING" | "SUSPENDED";
  createdAt: string; members: number; ownerName: string | null; ownerEmail: string | null;
}
export const platformApi = {
  overview: () => request<PlatformOverview>("/api/platform/overview"),
  institutions: () => request<PlatformInstitution[]>("/api/platform/institutions"),
  changeStatus: (publicId: string, status: PlatformInstitution["status"], reason: string) =>
    request<PlatformInstitution>(`/api/platform/institutions/${publicId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, reason }),
    }),
};

// --- Override review flags (PRD 6.6) ---
// A facilitator whose share of manual overrides went over the alert rate.
// Totals are null for a reviewer who may see only some of the cohorts.
export type FlagStatus = "OPEN" | "ACKNOWLEDGED" | "RESOLVED";
export interface OverrideReviewFlag {
  publicId: string;
  institutionPublicId: string;
  institutionName: string;
  facilitatorPublicId: string;
  facilitatorName: string;
  status: FlagStatus;
  routedTo: "REVIEWERS" | "INSTITUTION_OWNERS" | "PLATFORM_ADMINS" | "NONE";
  windowStart: string;
  windowEnd: string;
  overrideCount: number | null;
  recordCount: number | null;
  ratePercent: number | null;
  alertPercent: number;
  targetPercent: number;
  cohorts: { cohortPublicId: string; cohortName: string; overrideCount: number; recordCount: number }[];
  note: string | null;
  createdAt: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
}
// Reviewers at this institution, or (platform) flags nobody here could review.
export const overrideReviewApi = {
  list: () => request<OverrideReviewFlag[]>("/api/attendance/override-flags"),
  get: (publicId: string) => request<OverrideReviewFlag>(`/api/attendance/override-flags/${publicId}`),
  acknowledge: (publicId: string) =>
    request<OverrideReviewFlag>(`/api/attendance/override-flags/${publicId}/acknowledge`, { method: "POST" }),
  resolve: (publicId: string, note: string) =>
    request<OverrideReviewFlag>(`/api/attendance/override-flags/${publicId}/resolve`,
      { method: "POST", body: JSON.stringify({ note: note.trim() || null }) }),
};
export const platformOverrideReviewApi = {
  list: () => request<OverrideReviewFlag[]>("/api/platform/override-flags"),
  acknowledge: (publicId: string) =>
    request<OverrideReviewFlag>(`/api/platform/override-flags/${publicId}/acknowledge`, { method: "POST" }),
  resolve: (publicId: string, note: string) =>
    request<OverrideReviewFlag>(`/api/platform/override-flags/${publicId}/resolve`,
      { method: "POST", body: JSON.stringify({ note: note.trim() || null }) }),
};

// --- Consent (privacy notice) ---
export type ConsentType = "GENERAL" | "GPS";
export interface ConsentStatus {
  currentVersion: string;
  consentRequired: boolean;
  consentGiven: boolean;
  consentVersion: string | null;
  consentGivenAt: string | null;
  consentWithdrawnAt: string | null;
  gpsConsentGiven: boolean;
  gpsConsentVersion: string | null;
  gpsConsentAt: string | null;
}
export const consentApi = {
  // Public: the notice version the consent box stands for.
  version: () => request<{ currentVersion: string }>("/api/consent/version", {}, false),
  status: () => request<ConsentStatus>("/api/consent"),
  give: (type: ConsentType, version: string) =>
    request<ConsentStatus>("/api/consent", { method: "POST", body: JSON.stringify({ type, version }) }),
  withdraw: (type: ConsentType) =>
    request<ConsentStatus>("/api/consent/withdraw", { method: "POST", body: JSON.stringify({ type }) }),
};

// --- Disputes (B2). Students see "Ask about this" and "My questions"; staff and the API say "dispute". ---
export type DisputeKind = "CLASS_ATTENDANCE" | "DAILY_CHECK_IN" | "GRADE";
export type DisputeStatus = "OPEN" | "IN_REVIEW" | "RESOLVED" | "WITHDRAWN";
export type DisputeOutcome = "UPHELD" | "NOT_UPHELD";
export interface Dispute {
  publicId: string;
  kind: DisputeKind;
  status: DisputeStatus;
  outcome: DisputeOutcome | null;
  studentPublicId: string;
  studentName: string;
  cohortPublicId: string;
  cohortName: string;
  subjectPublicId: string | null;
  subjectName: string | null;
  itemPublicId: string;
  itemLabel: string;
  itemDate: string | null;
  // The record as it stands ("ABSENT" with no record), or the grade in words.
  currentValue: string;
  gradingType: "MARKS" | "PERCENTAGE" | "PASS_FAIL" | "FEEDBACK_ONLY" | null;
  maxMarks: number | null;
  requestedStatus: "PRESENT" | "LATE" | null;
  reason: string;
  resolutionNote: string | null;
  resolvedByName: string | null;
  createdAt: string;
  reviewStartedAt: string | null;
  resolvedAt: string | null;
  withdrawnAt: string | null;
  // Only for admins with MANAGE_DISPUTES and the super admin.
  passedToAdminAt: string | null;
  passedByName: string | null;
  adminNote: string | null;
  canUphold: boolean;
  canDecline: boolean;
  canPass: boolean;
}
export interface RaiseDispute {
  kind: DisputeKind;
  sessionPublicId?: string;
  resumptionSessionPublicId?: string;
  submissionPublicId?: string;
  requestedStatus?: "PRESENT" | "LATE";
  reason: string;
}
export interface ResolveDispute {
  outcome: DisputeOutcome;
  note?: string;
  correctedStatus?: "PRESENT" | "LATE";
  score?: number;
  passed?: boolean;
  feedback?: string;
}
export const disputeApi = {
  raise: (body: RaiseDispute) => request<Dispute>("/api/disputes", { method: "POST", body: JSON.stringify(body) }),
  mine: () => request<Dispute[]>("/api/disputes/mine"),
  withdraw: (publicId: string) => request<Dispute>(`/api/disputes/${publicId}/withdraw`, { method: "POST" }),
  list: (filters: { status?: DisputeStatus; cohortPublicId?: string; kind?: DisputeKind } = {}) => {
    const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]).toString();
    return request<Dispute[]>(`/api/disputes${q ? `?${q}` : ""}`);
  },
  get: (publicId: string) => request<Dispute>(`/api/disputes/${publicId}`),
  startReview: (publicId: string) => request<Dispute>(`/api/disputes/${publicId}/start-review`, { method: "POST" }),
  passToAdmin: (publicId: string, note: string) =>
    request<Dispute>(`/api/disputes/${publicId}/pass-to-admin`, { method: "POST", body: JSON.stringify({ note }) }),
  resolve: (publicId: string, body: ResolveDispute) =>
    request<Dispute>(`/api/disputes/${publicId}/resolve`, { method: "POST", body: JSON.stringify(body) }),
};
