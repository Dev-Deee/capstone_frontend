# Design audit (D0)

Audited 23 Dec 2026, on frontend develop `a5a0896`. The app ran locally against a throwaway
copy of the database, `cadence_browser`, with a school built by #20's `school.setup.ts`. No code
was changed.

**Screenshots:** every screen, at 360, 768 and 1280 px, for every role: 168 in total. They stay
outside the repo because of their size. A selection is in `docs/design/audit/`. Two things in
them aren't the app:
- **The round "N" bubble** at the bottom left is Next.js's dev-mode indicator. It isn't in production builds.
- **Blank areas on the home page** are scroll-reveal sections that a full-page capture doesn't trigger.

## 1. Screens by role

| Role | Screens (routes) |
|---|---|
| Signed out | `/` (landing), `/signup`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/accept-invite`, `/verify-email`, `/verify-email-code`, `/scan`, `/attend/session/[qrToken]`, `/attend/resumption/[qrToken]` |
| Student | `/dashboard/student` (check-in: class code and daily resumption tabs), `…/attendance`, `…/assignments`, `…/learning`, `…/profile` (account settings), `/dashboard/notifications`, `/dashboard/messages` |
| Facilitator | `/dashboard/facilitator`, `…/classes` (tabs: students, attendance, assignments), `…/courses`, `…/courses/[id]`, `…/assignments/[id]/review`, `…/analytics`, `…/profile`; notifications, messages |
| Admin (cohort-scoped) | `/dashboard/admin`, `…/people` (tabs: users, student invites, facilitator assignments), `…/people/[id]`, `…/cohorts`, `…/cohorts/[id]`, `…/courses`, `…/courses/[id]`, `…/attendance` (tabs: today, history), `…/analytics` |
| Owner / super admin | `/dashboard/super-admin`, `…/analytics`, `…/institution`, `…/cohorts`, `…/cohorts/[id]`, `…/subjects`, `…/courses`, `…/courses/[id]`, `…/assignments`, `…/assignments/[id]/review`, `…/invites` (tabs: student codes, staff), `…/users` (tabs: users, roles), `…/users/[id]`, `/dashboard/new-institution`; also the admin attendance page |
| Platform admin | `/dashboard/platform`, `/dashboard/platform/account` |

These routes are now redirects to a tab of another page, and nothing links to them:
`/admin/invite-codes`, `/admin/facilitator-assignments`, `/admin/resumption`,
`/admin/resumption/attendance`, `/facilitator/attendance`, `/facilitator/assignments`,
`/super-admin/admin-roles`, `/super-admin/invite-codes` and `/super-admin/staff-invites`.

Not captured:
- Course and assignment detail pages (the test school has none).
- The live student check-in at `/attend/session/[qrToken]`: this needs a real token, and the invalid-token state was captured.
- Screens that don't exist yet. These are A9's: override review, consent flows and the cohort switcher.

**Components:** 125 `.tsx` files, about 12,500 lines.
- **`components/ui`:** Avatar, Breadcrumbs, CollapsibleGroup, ListToolbar, RowMenu, Table.
- **Other shared pieces:**
  - PageHeader, TabBar/TabbedPage and AttendanceStatusBadge.
  - Charts: Bar, Donut, Line.
  - Notifications, messages, courses, review, users.
  - 17 "section" components and the marketing parts.
- **Missing:** shared Button, Input, Select, Field, Card, Badge, Dialog, Toast, Banner, EmptyState and Skeleton components.

## 2. Styling stack

- Tailwind 3.4, with no component library. The only runtime dependencies are `html5-qrcode` and `qrcode.react`.
- **Colour:** `app/palette.css` turns Tailwind's default palette into CSS variables: gray, blue, red, green, amber, yellow, orange, each in 11 shades. `tailwind.config.js` maps every class onto them, so `.dark` can re-theme the app. **A dark theme and a toggle already exist** (`ThemeToggle`, in the sidebar). The brief says light only. The toggle is behaviour, so removing it is a decision for you (see §6).
- **Type:**
  - Two families: **Geist**, the sans for body text, and **Instrument Serif**, a display face used for every page title, greeting and stat number. Both are self-hosted through `next/font`.
  - 8 text sizes are in use (`xs` to `5xl`), plus arbitrary ones such as `text-[10.5px]` and `text-[15px]`.
- **Sidebar and hero:** navy `#0c1f4a`, with a blurred blue blob behind the sidebar (`blur-3xl`). The login and landing heroes use a gradient and a grid.

## 3. Inconsistencies (measured in the code)

| What | Count |
|---|---|
| Accent families in use | 6 (blue 373 uses, red 215, green 140, amber 45, orange 9, yellow 2), plus navy hard-coded 7 times |
| Hard-coded hex colours in components | 13 (6 values) |
| Border radius values | 11 (`rounded-lg` 227, `-full` 60, `-xl` 52, `-md` 45, `-2xl` 32, `[2rem]` …) |
| Padding values | 17 distinct, including off-grid 0.5/1.5/2.5/3.5 (130 uses) |
| Shadows | 4 kinds, 75 uses |
| `<button>` styles | **31 different class sets across 70 buttons.** The main primary button alone comes in 6 variants (`px-4`/`px-5`/none, `rounded-lg`/`-md`, `text-sm`/`text-[15px]`, `py-2`/`py-2.5`) |
| Input styles | `inputClass` is copied into 9 files, in 3 variants (`flex-1` vs `w-full`, `py-2` vs `py-2.5`, with and without `bg-surface`). Selects render with a grey browser default that doesn't match inputs (staff invite form) |
| Loading states | 22 files use `animate-pulse` skeletons; 35 still show plain "Loading…" text |
| Empty states | 19 ad hoc "No … yet" lines, each styled on the spot |
| Avatars | Initials coloured by name hash (yellow, green, red, grey). Decorative colour that reads like status |
| Emoji as icons | 6 (✓, 📎, 🌐, 🔑) |
| Labels in caps | Small uppercase tracked labels above titles ("SUPER ADMIN", "ALPHA MY06XMFN", "PLATFORM"), in blue |

## 4. Accessibility problems seen

1. **Low-contrast text.** `text-gray-400` (`#9CA3AF`, **2.54:1** on white, 2.43:1 on the page grey) is used 227 times for real text: emails under names, hints, table metadata, placeholders. AA needs 4.5:1.
2. **Inputs edged at 1.24:1.** Inputs use `border-gray-200` (`#E5E7EB`), so the input edge is 1.24:1 against white. Controls need 3:1.
3. **Focus.** 86 elements use `focus:outline-none`, and 157 use `focus:ring` (mouse focus too). Only 15 use `focus-visible`. Some buttons have no visible keyboard focus at all.
4. **Errors aren't linked to their fields.** There are 0 uses of `aria-describedby` and 1 of `aria-invalid`.
5. **Labels.** There are 79 `<label>` elements but only 18 `htmlFor`, across 135 inputs, selects and textareas. Many fields rely on placeholders: the staff invite form (First name, Last name, Email, Phone) and the session-code input.
6. **Status changes are rarely announced.** There are only 10 `aria-live` or `role=status|alert` regions.
7. **Colour-only meaning.**
   - The "Lowest attendance" bar is red for 0%.
   - Status pills mostly carry text, which is good.
   - The avatar colours carry no meaning but look like they do.
8. **Small touch targets.** The row menu button is 32 px (`RowMenu`, on every table), and the theme toggle is 28 px tall. The target is 44 px.
9. **Reduced motion** is handled only for the sign-in entrance and the reveal animation. The 30 `animate-pulse` skeletons and the sidebar transitions ignore it.

## 5. Layout problems seen in the browser

- **The owner's staff invite form scrolls sideways at 360 px** (135 px of overflow). The first and last name fields stay side by side and push the card out (`audit/owner_dashboard-super-admin-staff-invites-360.png`). This is the only overflow in the 168 captures.
- **The student check-in at 360 px:**
  - The "Mark Present" button wraps onto two lines next to the code field.
  - The cohort shows as an uppercase blue tag ("ALPHA MY06XMFN").
  - The dashboard code entry has no biometric step; that step exists only on the QR check-in pages (`/attend/session/…` and `/attend/resumption/…`), so the same task looks different depending on the route (`audit/student_dashboard-student-360.png`).
- **Serif titles.** Page titles and stat numbers in the serif display face ("Good afternoon, Folake.", "2", "0%") give a magazine feel that the brief's "one family" rules out.
- **The sidebar bottom block** holds the user card, the institution switcher, "Dark mode" and "Sign out": four controls stacked in one panel. The institution switcher truncates the name ("Feature School myO…").
- **The platform console lists every institution on one page:** 145 rows with no paging, so the page is 9,800 px tall.

## 6. Questions and findings for later (not fixed)

- **The dark theme and toggle exist.** The brief says light only, and tokens should allow dark later. Options:
  - Keep the toggle working on the new tokens.
  - Hide it until a dark theme is designed.

  Hiding it is a behaviour change, so it's your call at D2.
- **Instrument Serif** would be dropped (one family). The display headlines change look, not text.
- **Redirect-only routes (listed in §1)** could be removed later. That's outside this pass.
- **Platform console paging** is a missing feature: listed, not built.
- **Text changes the E2E specs may depend on** will be listed in each PR. None are planned in D1.
