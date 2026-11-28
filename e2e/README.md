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

Each run creates its own school with unique names, so runs never collide and the
database never needs resetting.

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
