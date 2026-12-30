# Daily use follow-up

Implementation checklist for the approved daily-use changes. The starting point is
[the engineering plan](IMPLEMENTATION_PLAN.md) and the [daily-use evidence](VALIDATION.md).
The current source baseline is GitHub main `ba8fdb552724db44a022bb2b11a343ed9b08291a51488169c192d585e23939aa`,
tree `c43ebd894db9f9ab8151a2136e204db1d2d97b1b224e4c16e393d35933c9c021`.

Work in the order below. Preserve the approved visual design, offline operation,
privacy, existing plans and transition reminders, and the owner signing identity.
Use synthetic data throughout. Check an item only when the associated evidence
exists. Record the source revision and command or observation for each check.

## 1. Screen and keyboard review

Inventory the routes and overlays in `src/app` and the shared components they
render. Record the surface-by-surface evidence in the [screen layout audit](SCREEN_LAYOUT_AUDIT.md).
Account for status and navigation bars, camera cutouts and landscape
edges, headers and tab bars, keyboard resizing, and screen-reader access.
Inspect individual exceptions after correcting shared layouts.

- [x] L01 · Record a route and overlay matrix with the layout owner, relevant
  edge and keyboard states, and verification evidence for every surface.
- [ ] L02 · Verify lock, privacy loading, storage failure and retry, restore
  preview and deletion confirmation never reveal protected content while locked.
- [ ] L03 · Verify welcome, discovery, situations, suggestions, catalog,
  practice details and onboarding completion at normal and enlarged text sizes.
- [ ] L04 · Verify Today, Plans and Notes tab content and navigation remain
  reachable above system bars and below cutouts. Include Add and Help.
- [ ] L05 · Verify plan and note capture, detail, edit, archive and linking,
  journal dates, writing, guidance and Quick check-in.
- [ ] L06 · Verify settings, privacy, app lock, backup and restore, reminder
  settings and editors, pauses, day changes, review, history and impressions.
- [ ] L07 · Verify capacity, plan picker, reminder picker, confirmation and
  other modal or sheet states, including dismiss and system Back.
- [ ] L08 · Focus each input type with the keyboard open. The focused field
  remains visible, the user can scroll to the bottom actions, and a first tap
  reaches the action. Preserve the draft and focus across keyboard changes,
  validation errors and retry. Check cancellation and unsaved-change handling.
- [ ] L09 · Record host and browser evidence at normal and narrow enlarged
  viewports. Inspect screenshots and interaction paths. Record real Android
  keyboard, system bars, cutouts, system Back, font scaling, TalkBack and
  app-switcher checks separately with device, OS and build. Leave unavailable
  device checks open.

## 2. First-practice setup

- [x] O01 · Save the explicitly selected main practice before displaying the
  optional setup screen. Show the saved main practice on that screen.
- [x] O02 · Offer Add another practice through the existing picker and catalog.
  Allow up to two extras and preserve the main choice and its history.
- [x] O03 · Offer one optional daily practice reminder and the existing capacity
  reminder schedules from the same screen. No permission prompt occurs unless
  the user explicitly enables a reminder.
- [x] O04 · Continue to Today remains available without extra practices or
  reminders. Preserve skip and import paths and avoid duplicate writes on retry
  or return from the system permission screen.
- [ ] O05 · Record synthetic host and browser evidence for the main-only,
  additional-practice, permission-denied, skip and import paths. Leave native
  permission and lifecycle verification open until tested on Android.

## 3. Today and Settings entry points

- [x] T01 · Both full and compact practice cards offer Quick check-in and Set
  check-in reminder. Use the existing current-day journal and practice-answer
  flow, preserving the surrounding plan and cue behavior.
- [x] T02 · Set check-in reminder opens the shared daily reminder editor.
  Existing schedules show their time and allow editing or disabling.
- [x] T03 · My capacity offers Set/manage capacity reminders and opens the
  existing transition schedule editor. Settings uses the same scheduler and
  labels it Capacity reminders.
- [ ] T04 · Record host and browser evidence for both card variants, the
  capacity entry point and the Settings route. Check back navigation and
  permission denial without changing saved data.

## 4. Shared daily practice reminder

- [ ] R01 · Provide one user-chosen opt-in local daily notification shared
  across active practices. Do not schedule a separate alert for each practice.
  Reuse existing permission, exact scheduling and generic notification handling.
- [ ] R02 · The Today entry point and an eligible notification open the same
  current-day Journal Quick check-in. Resolve protected records only after the
  access gate. A stale cold open or identifiable stale daily slot opens Today
  without a write. An unidentifiable stale warm open preserves the current route.
- [ ] R03 · Notification title, body and delivery payloads contain no practice,
  journal or contact content. Opening or dismissing never writes an answer.
  Save only after an explicit answer and preserve existing correction behavior.
- [ ] R04 · Respect existing pauses, requests for space, permission changes and
  restore review. Imported reminders remain off until reviewed. Preserve plan
  and transition scheduling and their destinations.
- [ ] R05 · Cover enable, edit, disable, multiple active practices, stale and
  grouped alerts, lock, pause and restore with synthetic tests. Record browser
  navigation and screenshot review. Verify native permission, delivery,
  cancellation and lock behavior on Android when available.

## Release evidence

- [x] E01 · Increase the version from 0.1.1 and Android version code 3 for the
  owner update. Preserve the application ID and signing identity.
- [ ] E02 · Review the full diff for private data and unintended changes, then
  publish and merge the reviewed pull request. Confirm the exact GitHub main
  commit and tree after merge.
- [ ] E03 · Run the strict owner `--ui` build once from the verified merged
  commit. Record the command, source and tree, host and browser results,
  inspected screenshots, APK hash, ABI, signature and privacy audit.
- [ ] E04 · Record installed Android evidence separately. Until device checks
  are complete, retain the existing release hold and state which checks remain
  pending. Never distribute a feature-branch APK.

## Evidence recorded during implementation

| Acceptance | Evidence |
| --- | --- |
| O01, O02, O04 | Focused Expo Router tests in `src/navigation/__tests__/navigation.test.ts` passed for first practice, adding an extra, continuing, skipping and returning from backup selection. Session handoff tests passed for repeated consumption and a different restored main. |
| L01 | The source inventory and inset ownership are recorded in [the screen layout audit](SCREEN_LAYOUT_AUDIT.md). Focused host checks cover shared edge and keyboard geometry and draft retention. |
| O03, O04, T01, T02, T03 | The synthetic browser check `node scripts/verify-ui/run.cjs --daily-use` passed at 390×844 and 320×640 with 1.4× text. It covers scrolling to Continue with both reminders unset, adding a practice, choosing a reminder time, denied access, disabling, capacity navigation and repeated Quick check-in. |
| R02 | The same browser check opens Quick check-in from Today and from single and grouped daily notifications, then routes a stale group to Today. Native delivery and the lock boundary require Android verification. |
| E01 | `app.json` sets version 0.1.2 and Android code 4. The application ID remains `dev.mend.foundation`. Signing configuration is unchanged. |

The browser run used synthetic state and Chromium 158.0.8127.0. Captures include
`evidence-finish-setup`, `evidence-today-card`, `evidence-today-quick`,
`evidence-compact-practice` and `evidence-reminder-quick` at both sizes. They
remain outside the source tree. The merged revision and strict owner build
evidence will be recorded with the release. Physical Android checks remain open.

Scoped host evidence includes five layout suites with 30 tests and five
scheduler suites with 53 tests. The scheduler's pinned-JDK
`scripts/check-reminders.sh` run reported 1,082 Java checks and 29 Python
tests. These scopes may overlap with the focused UI tests and are not added
together. The focused Expo Router and handoff run passed seven selected tests
across two suites. A separate selected router test passed for repeated
same-day Quick check-in without writes.

## Guidance and decisions

The [required guidance](REQUIRED_SKILLS.md) and [repository instructions](../../AGENTS.md)
apply. Expo Router's native stack and route structure inform navigation.
Expo native UI and Expo UI guidance favor accessible native controls and
scrollable forms. Vercel's React Native rules support safe-area handling,
native modals, derived state and virtualized long lists. The approved Mend
design and existing offline architecture remain the constraints. UI/UX Pro Max
accessibility, form feedback and responsive layout guidance informs the review.
Where existing custom controls are needed for the approved design, retain them
and verify their accessibility and behavior.
