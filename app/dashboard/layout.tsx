"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { canOpenDashboardPath, homeFor, useAuth } from "@/lib/auth-context";
import { userApi } from "@/lib/api";
import InstitutionSwitcher from "@/components/InstitutionSwitcher";
import ThemeToggle from "@/components/ThemeToggle";
import NotificationBell from "@/components/notifications/NotificationBell";
import { useUnreadCount } from "@/components/notifications/useUnreadCount";
import InstallAppButton from "@/components/pwa/InstallAppButton";
import { useMessageUnread } from "@/components/messages/useMessageUnread";
import { AppShell, Button, Spinner, cx, focusRing, type NavItem as ShellItem } from "@/components/ds";

type IconName = "home" | "book" | "settings" | "people" | "calendar" | "building" | "layers" | "mail" | "classes" | "chart" | "globe" | "check" | "chat" | "flag" | "pulse" | "question";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
}

// Direct messages and announcements: every institution role, not the platform console.
const MESSAGES: NavItem = { href: "/dashboard/messages", label: "Messages", icon: "chat" };

const NAV_BY_ROLE: Record<string, NavItem[]> = {
  STUDENT: [
    { href: "/dashboard/student", label: "Dashboard", icon: "home" },
    { href: "/dashboard/student/learning", label: "My Learning", icon: "book" },
    { href: "/dashboard/student/questions", label: "My questions", icon: "question" },
    MESSAGES,
    { href: "/dashboard/student/profile", label: "Account Settings", icon: "settings" },
  ],
  FACILITATOR: [
    { href: "/dashboard/facilitator", label: "Overview", icon: "home" },
    { href: "/dashboard/facilitator/classes", label: "My Classes", icon: "classes" },
    { href: "/dashboard/facilitator/courses", label: "Courses", icon: "book" },
    { href: "/dashboard/facilitator/at-risk", label: "At-risk attendance", icon: "pulse" },
    MESSAGES,
    { href: "/dashboard/facilitator/analytics", label: "Analytics", icon: "chart" },
    { href: "/dashboard/facilitator/disputes", label: "Disputes", icon: "question" },
    { href: "/dashboard/facilitator/profile", label: "Account Settings", icon: "settings" },
  ],
  ADMIN: [
    { href: "/dashboard/admin", label: "Home", icon: "home" },
    { href: "/dashboard/admin/analytics", label: "Analytics", icon: "chart" },
    { href: "/dashboard/admin/people", label: "People", icon: "people" },
    { href: "/dashboard/admin/cohorts", label: "Cohorts & Subjects", icon: "layers" },
    { href: "/dashboard/admin/courses", label: "Courses", icon: "book" },
    { href: "/dashboard/admin/attendance", label: "Attendance", icon: "calendar" },
    { href: "/dashboard/admin/override-reviews", label: "Override reviews", icon: "flag" },
    { href: "/dashboard/admin/at-risk", label: "At-risk attendance", icon: "pulse" },
    { href: "/dashboard/admin/disputes", label: "Disputes", icon: "question" },
    MESSAGES,
    { href: "/dashboard/admin/account", label: "Account Settings", icon: "settings" },
  ],
  PLATFORM: [
    { href: "/dashboard/platform", label: "Platform", icon: "globe" },
    { href: "/dashboard/platform/override-reviews", label: "Override reviews", icon: "flag" },
    { href: "/dashboard/platform/account", label: "Account", icon: "settings" },
  ],
  SUPER_ADMIN: [
    { href: "/dashboard/super-admin", label: "Home", icon: "home" },
    { href: "/dashboard/super-admin/analytics", label: "Analytics", icon: "chart" },
    { href: "/dashboard/super-admin/institution", label: "Institution", icon: "building" },
    { href: "/dashboard/super-admin/cohorts", label: "Cohorts & Subjects", icon: "layers" },
    { href: "/dashboard/super-admin/courses", label: "Courses", icon: "book" },
    { href: "/dashboard/super-admin/assignments", label: "Assignments", icon: "check" },
    { href: "/dashboard/super-admin/invites", label: "Invites", icon: "mail" },
    { href: "/dashboard/super-admin/users", label: "Users & Roles", icon: "people" },
    { href: "/dashboard/admin/attendance", label: "Attendance", icon: "calendar" },
    { href: "/dashboard/super-admin/override-reviews", label: "Override reviews", icon: "flag" },
    { href: "/dashboard/super-admin/at-risk", label: "At-risk attendance", icon: "pulse" },
    { href: "/dashboard/super-admin/disputes", label: "Disputes", icon: "question" },
    MESSAGES,
    { href: "/dashboard/super-admin/account", label: "Account Settings", icon: "settings" },
  ],
};

// Where the logo takes each role — always their own home page.
const HOME_BY_ROLE: Record<string, string> = {
  STUDENT: "/dashboard/student",
  FACILITATOR: "/dashboard/facilitator",
  ADMIN: "/dashboard/admin",
  SUPER_ADMIN: "/dashboard/super-admin",
  PLATFORM: "/dashboard/platform",
};

const ROLE_LABEL: Record<string, string> = {
  STUDENT: "Student",
  FACILITATOR: "Facilitator",
  ADMIN: "Admin",
  SUPER_ADMIN: "Super Admin",
  PLATFORM: "Platform",
};

function highestRole(roles: string[], platformAdmin: boolean): string {
  if (roles.length === 0 && platformAdmin) return "PLATFORM"; // platform admin outside any institution
  if (roles.includes("SUPER_ADMIN")) return "SUPER_ADMIN";
  if (roles.includes("ADMIN")) return "ADMIN";
  if (roles.includes("FACILITATOR")) return "FACILITATOR";
  return "STUDENT";
}

// Stroke icons drawn to sit quietly beside nav labels.
const ICON_PATHS: Record<IconName, React.ReactNode> = {
  home: <><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M10 21v-6h4v6" /></>,
  book: <><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z" /><path d="M4 19a2 2 0 0 1 2-2h13" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2.5v3M12 18.5v3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M2.5 12h3M18.5 12h3M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1" /></>,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" /><path d="M18 14.3A6.5 6.5 0 0 1 21.5 20" /></>,
  calendar: <><rect x="3" y="4.5" width="18" height="16.5" rx="2" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4" /><path d="m9 15 2 2 4-4" /></>,
  building: <><path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" /><path d="M16 9h2a2 2 0 0 1 2 2v10" /><path d="M2 21h20M8 7h4M8 11h4M8 15h4" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5z" /><path d="m3 13 9 5 9-5" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 6.5 8.5 6 8.5-6" /></>,
  classes: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
  chart: <><path d="M3 3v18h18" /><path d="M7 15v2M11 11v6M15 7v10M19 12v5" /></>,
  check: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M9 3.5V5h6V3.5" /><path d="m8.5 13 2.5 2.5 4.5-5" /></>,
  chat: <><path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z" /><path d="M8.5 10.5h7M8.5 13.5h4.5" /></>,
  flag: <><path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" /></>,
  pulse: <><circle cx="10" cy="8" r="3.5" /><path d="M3.5 20a6.5 6.5 0 0 1 13 0" /><circle cx="18.5" cy="6.5" r="2" /></>,
  question: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.4v.8" /><path d="M12 17h.01" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18" /></>,
};

function Icon({ name }: { name: IconName }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[name]}
    </svg>
  );
}

function Wordmark({ href }: { href: string }) {
  return (
    <Link href={href} aria-label="Cadence — home" className={cx("flex items-center gap-2 rounded-control", focusRing)}>
      <span className="grid h-8 w-8 place-items-center rounded-control border border-line text-accent">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M3 12h4l2-5 4 10 2-5h6" />
        </svg>
      </span>
      <span className="text-base font-semibold text-fg">Cadence</span>
    </Link>
  );
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { roles, logout, isLoading, platformAdmin } = useAuth();
  const pathname = usePathname();
  const [me, setMe] = useState<{ fullName: string; profileImageUrl: string | null } | null>(null);

  useEffect(() => {
    if (isLoading) return;
    userApi.getMe().then(setMe).catch(() => {});
  }, [isLoading]);

  // One poller for every bell. A platform admin outside any institution has
  // no institution to be notified in.
  const unread = useUnreadCount(!isLoading && !(roles.length === 0 && platformAdmin));
  const unreadMessages = useMessageUnread(!isLoading && roles.length > 0);

  // Another role's area (e.g. a student typing /dashboard/super-admin): go
  // home instead of rendering that page's shell. The API refuses the data
  // either way; this keeps the screens honest.
  const router = useRouter();
  const allowed = canOpenDashboardPath(pathname, roles, platformAdmin);
  useEffect(() => {
    if (!isLoading && !allowed) router.replace(homeFor(roles, platformAdmin));
  }, [isLoading, allowed, roles, platformAdmin, router]);

  if (isLoading || !allowed) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 bg-canvas text-sm text-fg-muted">
        <Spinner /> Loading…
      </div>
    );
  }

  const role = highestRole(roles, platformAdmin);
  // A platform admin also runs the platform console, whatever their role in
  // the institution they're working in.
  const items: NavItem[] = [
    ...(NAV_BY_ROLE[role] || []),
    ...(platformAdmin && role !== "PLATFORM" ? [{ href: "/dashboard/platform", label: "Platform", icon: "globe" as IconName }] : []),
  ];
  const nav: ShellItem[] = items.map((item) => ({
    href: item.href,
    label: item.label,
    icon: <Icon name={item.icon} />,
    ...(item.href === MESSAGES.href && unreadMessages > 0
      ? { badge: unreadMessages > 99 ? "99+" : unreadMessages, badgeLabel: `${unreadMessages} unread` }
      : {}),
  }));

  const account = (
    <div className="space-y-2">
      <div className="flex items-center gap-3 px-1">
        {me?.profileImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={me.profileImageUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-canvas text-xs font-semibold text-fg-muted ring-1 ring-line">
            {me ? initials(me.fullName) : ""}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-fg">{me?.fullName ?? " "}</p>
          <p className="truncate text-xs text-fg-subtle">{ROLE_LABEL[role]}</p>
        </div>
      </div>
      <div className="flex min-h-11 items-center justify-between px-1">
        <span className="text-sm text-fg-muted">Dark mode</span>
        <ThemeToggle />
      </div>
      <InstallAppButton />
      <Button variant="secondary" className="w-full" onClick={() => logout()}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l5-5-5-5" /><path d="M15 12H4" />
        </svg>
        Sign out
      </Button>
    </div>
  );

  return (
    <AppShell
      brand={<Wordmark href={HOME_BY_ROLE[role]} />}
      switcher={<InstitutionSwitcher />}
      nav={nav}
      current={pathname}
      account={account}
      topBarExtra={<NotificationBell unread={unread} />}
      headerExtra={<NotificationBell unread={unread} />}
      contentClassName="mx-auto w-full max-w-6xl pb-10 md:px-4 md:pt-4"
    >
      {children}
    </AppShell>
  );
}
