# Design direction (D1): two options

> **Decision (23 Dec 2026): approved, direction B (Calm blue).**
> - Light is the default and the design target.
> - The existing dark theme and its toggle stay. Dark gets **token-level support only**: every colour is a variable with a dark value, but dark isn't designed or reviewed screen by screen.
> - **Phones keep the "Open menu" drawer**, as #20's mobile spec expects. The bottom bar in the check-in prototype is not adopted.

Two directions for the same two screens:
- the student check-in on a phone (360 px);
- the admin people list on a laptop (1280 px).

The prototypes are static HTML in `docs/design/direction/`, rendered to PNG at 2x. They use Geist,
the font the app already self-hosts. **No app code has changed.** The pages show only the look:
the real screens keep their routes, labels, accessible names and behaviour.

Both directions share these choices, which follow the audit:

| | Shared choice |
|---|---|
| Type | **Geist only**, weights 400, 500, 600. Instrument Serif is dropped. Scale: 12/16, 14/20 (body), 16/24, 20/28, 24/32 (page title), 32/40 (rare display) as size/line height |
| Spacing | 4 px grid: 4, 8, 12, 16, 20, 24, 32, 40, 48 |
| Shell | Light sidebar (white, 1 px border) instead of navy with a blurred blob. The institution switcher sits at the top, with its label stacked over the name. On phones there's a top bar plus a bottom bar for the main sections |
| Surfaces | Thin borders, no shadows on cards. One radius per direction. No gradients, blur or emoji |
| Controls | 44 px tall (36 px compact on desktop toolbars). Control edges **≥ 3:1** against white. Focus is a 2 px ring in the accent colour, offset 2 px, on `:focus-visible` only |
| Status | Green, amber and red only as pill text with a dot *and* a word, never colour alone. Avatars are neutral, with no name-hashed colours |
| Copy | Short, plain, no exclamation marks: "Identity confirmed", "Can't see the code? Ask your facilitator." |

## Direction A: Ink

Monochrome. The accent is near-black, so hierarchy comes from weight and space, not colour.

| Token | Hex | Contrast on white | Contrast on page |
|---|---|---|---|
| page | `#FAFAFA` | — | — |
| surface | `#FFFFFF` | — | — |
| border (dividers) | `#E4E4E7` | 1.27 (decorative) | — |
| control edge | `#8A8A93` | **3.42** | 3.28 |
| text | `#18181B` | 17.72 | 16.97 |
| muted text | `#52525B` | 7.73 | 7.41 |
| subtle text (hints, emails) | `#71717A` | 4.83 | 4.63 |
| accent (primary button, focus, active nav) | `#18181B` | 17.72 | 16.97 |
| accent hover | `#3F3F46` | white on it: 10.44 | — |
| accent tint (active nav background) | `#F4F4F5` | accent on it: 16.12 | — |
| success / warning / danger text | `#15803D` / `#A16207` / `#B91C1C` | 5.02 / 4.92 / 6.47 | 4.81 / 4.72 / 6.20 |

Radius 6 px (cards 10 px).

![A: student check-in, phone](direction/a-ink-checkin.png)
![A: admin people list, laptop](direction/a-ink-people.png)

## Direction B: Calm blue

The same neutral structure with one restrained blue: deeper and less saturated than today's
`#2563EB`. It's used only for the primary action, focus, links and the active nav item.

| Token | Hex | Contrast on white | Contrast on page |
|---|---|---|---|
| page | `#F7F8FA` | — | — |
| surface | `#FFFFFF` | — | — |
| border (dividers) | `#E2E5EA` | 1.26 (decorative) | — |
| control edge | `#848D9D` | **3.35** | 3.15 |
| text | `#151A23` | 17.44 | 16.41 |
| muted text | `#4B5565` | 7.54 | 7.09 |
| subtle text (hints, emails) | `#677185` | 4.91 | 4.62 |
| accent | `#2B55C7` | 6.51 (white text on it: 6.51) | 6.12 |
| accent hover | `#2245A6` | white on it: 8.50 | — |
| accent tint (active nav background, selected rows) | `#EEF2FB` | accent on it: 5.80 | — |
| success / warning / danger text | `#15803D` / `#A16207` / `#B91C1C` | 5.02 / 4.92 / 6.47 | 4.72 / 4.63 / 6.09 |

Radius 8 px (cards 12 px).

![B: student check-in, phone](direction/b-blue-checkin.png)
![B: admin people list, laptop](direction/b-blue-people.png)

Today, for comparison: body hints use `#9CA3AF` (2.54:1, fails AA) and input edges use
`#E5E7EB` (1.24:1, fails the 3:1 control rule). Both directions fix those two.

## Recommendation: B, Calm blue

1. **The one thing to press stands out without shouting.** On the check-in screen a student on a phone, often in a hurry, needs to see the next action at a glance. In A the primary button, the active nav item, the focus ring and the body text are all the same near-black. In B the action is the only blue thing on the screen.
2. **Status colours stay distinct.** Green "present" and amber "suspended" read as status in both, but a blue accent never competes with them. In A, black controls next to coloured pills make the pills the loudest thing on the page.
3. **Continuity.** People already know Cadence as blue (the app's `theme-color`, its icons and today's buttons). B keeps that and drops the navy, gradient, blob and serif, which is what made it look decorated.
4. **Accessibility is equal.** Both pass AA everywhere. A has more contrast headroom, but B's accent is 6.5:1, well above 4.5:1.

A is the better choice if you want something starker and more "tool-like", and don't mind the primary action carrying less colour.

## Notes for D2 onwards (not decided here)

- **The check-in prototype shows the QR route's flow:** identity first, then the code. On the dashboard today, students enter a code with no biometric step. Restyling keeps each route's behaviour. Making the two routes the same flow would be a behaviour change, so it's listed rather than planned.
- **The six code boxes are a look.** Built, it stays **one input** with the same label and name, so #20's selectors still match.
- **The bottom bar** in the prototype is a proposal for D3, with shortened labels (Home, Learning, Attendance, More). #20's mobile spec opens an **"Open menu"** button, clicks a **"My Learning"** link in the drawer, then checks "Close menu" is off-screen. A bottom bar would either keep that drawer behind "More" with the same names, or need the spec updated. That's a gate at D3, not decided here.
- **Dark theme:** the tokens above are CSS variables, so a dark set can be added later. What to do with today's toggle is a D2 question (see `audit.md` §6).

**Gate passed:** "approved: direction", B, with the changes above.
