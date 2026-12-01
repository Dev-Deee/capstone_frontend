# End-to-end tests (Playwright)

These drive the real web app in Chrome against a real backend: real sign-up, real
invites, real messages. They complement the backend's unit and integration tests.

## What's covered

- **smoke.spec.ts** (desktop and phone sizes): public pages load with no errors and no
  sideways scrolling; signed-out visitors are sent to sign in; a wrong password shows a
  message; unknown pages 404; the app can be installed (manifest + service worker).
- **journey.spec.ts** (desktop): one new school from start to finish, with three people
  in three separate browsers:
  founder signs up → duplicate name refused → cohort + subject → facilitator invited and
  accepts from the email link → student registers with a cohort code → messages both
  ways (hostile HTML stays plain text; empty and 4,000-character messages) →
  announcement + notification → assignment handed in and visible to the founder for
  review → every page for each role opens → platform admin signs in → a student's admin
  API calls are refused → a student typing an admin URL is turned away.

- **school.setup.ts** builds one staffed school through the API before the feature
  specs run: founder, a cohort-scoped admin, two facilitators, two students, two
  cohorts, a subject and an admin role. Each feature spec signs in as whoever it needs
  (`as("student")`), so the specs don't depend on each other.
- **features/** — one file per area, driving the screens and checking the API refuses
  what the screens hide:
  - `auth` — sign-in per role, email verification, forgot/reset password, lockout after
    5 wrong passwords, change password, weak passwords, sign-out revokes the session,
    devices, forged/edited tokens.
  - `people` — users list and filters, suspend/restore, edit, move cohort, remove, admin
    roles, cohort-scoped admins, invite codes (one-use), facilitator assignments,
    one-time staff invite links.
  - `tenancy` — another school can't read or change anything (14 attempts), joining a
    second school and switching, starting another institution, leaving, platform admin
    suspend/reactivate, platform admin can't see inside schools.
  - `attendance` — class session code check-in, bad codes, other-class codes, overrides
    with reasons, closed sessions, daily resumption, QR link.
  - `assignments` — create in the UI, drafts hidden, hand in, link validation, other
    people's work, extension request + approval, redo, grading limits, release grades,
    regrade with reason, institution-wide review, close early.
  - `courses` — build with sections and a Drive link, publish, cohort visibility,
    ownership, link validation, unpublish.
  - `notifications` — due-soon and redo nudges (sent once, only to those who need them),
    message notifications collapse, bell + mark read + mark all read, ownership.
  - `messaging` — who may message whom, private conversations, body limits,
    announcement rules and deletion, unread badge.
  - `app-and-analytics` — offline page, nothing private cached, push switch, push
    endpoint validation, analytics pages and their access rules.
- **mobile.spec.ts** (phone size): the menu, main pages fit the screen, messages
  list → thread → back.

Each run creates its own school with unique names, so runs never collide and the
database never needs resetting. The nudge tests need the backend started with
`NUDGES_CRON='*/20 * * * * *'`; the offline tests need the web app started with
`NEXT_PUBLIC_ENABLE_SW=true`.

## Running

1. Start the backend with `EMAIL_PROVIDER=log` and its output going to a file. Invite
   links are read from that log, so nothing is emailed.
2. Start the web app: `npm run dev` (port 3000).
3. Run one of:

```bash
npm run e2e          # headless, desktop + phone
npm run e2e:watch    # a visible, slowed-down Chrome window (desktop only)
npm run e2e:report   # open the last report: each step with a screenshot, network and console
```

| Variable | Default | Meaning |
|---|---|---|
| `E2E_BASE_URL` | `http://localhost:3000` | the web app |
| `E2E_API_URL` | `http://localhost:8080` | the backend |
| `E2E_BACKEND_LOG` | `~/.local/share/cadence-local/backend.log` | where the backend writes its output |
| `E2E_BACKEND_ENV` | `~/.local/share/cadence-local/backend.env` | read for `PLATFORM_ADMIN_*` (or set those directly); the platform admin test is skipped without them |
| `E2E_VIDEO` | unset | set to record video (needs `npx playwright install ffmpeg`) |

The tests use the Chrome installed on the machine (`channel: "chrome"`), so no
Playwright browser download is needed. Never point these at production: they create
schools and accounts.
