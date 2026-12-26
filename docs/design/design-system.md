# Design system (D2)

Direction B, "Calm blue", as approved in `direction.md`. Tokens are in `app/tokens.css`, mapped to
Tailwind in `tailwind.config.js`. Components are in `components/ds/`. Every component and state is
on the dev-only page **`/design`** (`npm run dev`, then open `/design`). Production builds don't serve it.

D2 adds the system and changes no screen. Screens move onto it in D3 (shell) and D4 (screens by
role), and A9's new screens are built on it. **D3** moved the dashboard shell (`app/dashboard/layout.tsx`) onto
`AppShell`: light sidebar, switcher at the top, the phone "Open menu" drawer kept. Screenshots are in
`docs/design/shell/`. Until a screen moves, it keeps the older palette in
`app/palette.css`. When the last one has moved, that palette goes.

## Rules in one list

1. **One accent.** Blue (`accent`) is only for the primary action, focus, links and the active nav item. Everything else is neutral.
2. **Status is a dot and a word**, never colour alone: `<Badge tone="success">Present</Badge>`.
3. **One family**: Geist at 400, 500 and 600. No serif, no caps labels, no letter-spaced eyebrows.
4. **4 px grid** for every gap and padding: 4, 8, 12, 16, 20, 24, 32, 40, 48.
5. **Borders, not shadows.** Cards have a 1 px `line` border. Only overlays (menus, dialogs, toasts) have the one `shadow-overlay`.
6. **Two radii**: `rounded-control` (8 px) for controls, `rounded-card` (12 px) for cards, dialogs and menus. Pills are `rounded-full`.
7. **44 px targets.** Buttons, inputs, nav links, menu items and checkbox rows are 44 px tall. `compact` (36 px) is for desktop toolbars only.
8. **Focus** is a 2 px accent ring, offset 2 px, on keyboard focus only (`focusRing` in `components/ds/cx.ts`). Never remove it without a replacement.
9. **No** gradients, glass, blur, emoji icons, decorative blobs or name-coloured avatars.
10. **Motion** is short (`duration-fast` 120 ms, `duration-base` 200 ms, easing `ease-calm`) and turns off under reduced motion. Skeletons pulse only with `motion-safe`.

## Tokens

| Token (Tailwind name) | Light | Use |
|---|---|---|
| `canvas` | `#F7F8FA` | Page background |
| `panel` | `#FFFFFF` | Cards, inputs, menus |
| `line` | `#E2E5EA` | Dividers and card borders (decorative) |
| `edge` | `#848D9D` | Control edges: 3.35:1, above the 3:1 rule |
| `fg` | `#151A23` | Text, 17.4:1 |
| `fg-muted` | `#4B5565` | Secondary text, 7.5:1 |
| `fg-subtle` | `#677185` | Hints and metadata, 4.9:1. Never lighter than this for text |
| `accent` / `accent-hover` | `#2B55C7` / `#2245A6` | Primary action, focus, links, active nav. 6.5:1 |
| `accent-tint` | `#EEF2FB` | Active nav, selected rows |
| `on-accent` | white | Text on the accent |
| `success`, `warning`, `danger` | `#15803D`, `#A16207`, `#B91C1C` | Status text, with `-tint` backgrounds |

**Dark** (`.dark` on `<html>`, from the toggle) has a value for every token. Every text token
passes 4.5:1 on dark panels, and edges pass 3.5:1. In dark the accent is light (`#8AA6F2`), so
`on-accent` is dark. Dark has token-level support only: it isn't designed or reviewed screen by
screen. Use the tokens and dark comes for free; never write `dark:` classes in new code.

**Theme default:** light. Dark applies only when the person has chosen it with the toggle (saved per
browser). The operating system's setting is not followed.

**Layout width** (`app/tokens.css`; checked by `e2e/features/layout-width.spec.ts`):

| Token (Tailwind name) | Value | Use |
|---|---|---|
| `--container-page` (`max-w-page`) | 1440 px | The one container for public pages: landing, sign-in, register, invite, consent. Use `<Container>` |
| `--gutter` (`px-gutter`) | 24 px, 32 px from 1024 px | The container's side padding |
| `--container-app` (`max-w-app`) | 1400 px | App pages: the space beside the menu, up to this width. AppShell applies it; pages don't add their own cap |
| `--measure` (`max-w-measure`) | 720 px | Forms, detail pages and running text |

Tables and lists take the full width they're given. Don't put `max-w-5xl`-style caps on app pages.

**Type scale** (size/line height): `text-xs` 12/16 for hints and metadata; `text-sm` 14/20 for body;
`text-base` 16/24; `text-xl` 20/28 for section titles; `text-2xl` 24/32 for page titles; `text-display`
32/40, rarely.

## Components

| Component | Use it for | Notes |
|---|---|---|
| `Button` | Every action | See "Which button" below. `loading` shows a spinner, disables the button and sets `aria-busy`; pass the in-progress text ("Saving…"). |
| `Field` + `Input` / `Select` / `Textarea` | Every form control | `Field` gives the control its label, id, `aria-describedby` (hint and error) and `aria-invalid`. Fields are required by default in forms we design; optional ones say "(optional)". Never use a placeholder as a label. |
| `Checkbox`, `Radio`, `RadioGroup` | Choices | Native inputs, with the whole row as the target. A group of radios goes in `RadioGroup` with a legend. |
| `Card` | Grouping on a page | Optional header with a title, a one-line description and actions. |
| `Badge` | Status | Tone plus word. `neutral` has no dot. |
| `Tabs` | Switching views of one thing | The ARIA tabs pattern with arrow keys. Controlled, so the screen can keep the tab in the URL. |
| `DataTable` (`THead`, `HeadCell`, `Row`, `Cell`) | Lists of records | Has a caption. The header sticks inside the table's scroll area. `hideOnPhone` drops secondary columns below 768 px; what's left scrolls inside the card, never the page. A row with `onOpen` is a keyboard-reachable link to its detail page. |
| `Dropdown` | A row's or a page's secondary actions | A menu button with arrow keys and Escape. Its `label` names the thing ("Actions for Ada Obi"). Destructive items are red and open a confirmation. |
| `Dialog` | Confirmations, short forms | Native `<dialog>`: traps focus, closes on Escape, returns focus to the opener. Actions go in `footer`, primary last. |
| `Toast` (`ToastProvider`, `useToast`) | "It worked" after an action | Polite, auto-dismissed after 5 s. Never for errors that need action. |
| `Banner` | Page- or card-level messages | `danger` is an alert, read out at once; the other tones are status. Says what happened and what to do. |
| `EmptyState` | A list with nothing in it | One sentence, at most one action. |
| `Skeleton`, `SkeletonRows` | Loading | Put `aria-busy` and a visually hidden "Loading…" on the region. |
| `PageHeader` | The top of every page | Title, one line of description, and the page's actions. |
| `AppShell`, `SwitcherButton` | The layout | A light sidebar. On phones, the "Open menu" drawer with "Close menu", as today and as #20's mobile spec expects. The institution switcher sits at the top, showing the full name. |

## Which button

- **Primary**: the one thing the screen is for ("Mark present", "Send invites"). At most one per screen or dialog.
- **Secondary**: other actions beside it ("Export", "Edit").
- **Quiet**: low emphasis: "Cancel" in dialogs, actions inside rows and toolbars.
- **Destructive**: deletes, withdraws or removes something. It always confirms first, in a `Dialog` whose confirm button says what happens ("Yes, withdraw"), not "OK".
- Labels are verbs, in sentence case: "Send invite", not "Submit" or "SEND INVITE".

## Writing

- **Short and plain.** No exclamation marks, no "Oops". "Identity confirmed." "Can't see the code? Ask your facilitator."
- **An error says what happened and what to do**, next to the field it's about:
  - "Enter an email address, like name@school.edu.", not "Invalid input".
  - "That code has expired. Ask your facilitator for the new one.", not "Error 410".
  - For a page that fails to load: "Couldn't load the roster. Check your connection, then try again." Add a "Try again" button.
- **Empty states** say what will appear and how: "Students appear here once they join with a code."
- **Confirmations** name the consequence: "You'll be signed out on every device."
- Don't blame the person, and never show codes, tokens or other people's data in a message.

## Where A9's screens slot in

These screens are built on this system in A9: the override review page, the at-risk flag pages, the
cohort switcher and Account Settings for admins and super admins. They'll use:
- `PageHeader`;
- a `DataTable` with `Badge` statuses;
- a `Dialog` for "Resolve" with a `Textarea` note;
- an `EmptyState` with no flags ("No open flags. New ones appear after the nightly check.");
- `SwitcherButton` and a `Dropdown`-style list for the cohort switcher.
