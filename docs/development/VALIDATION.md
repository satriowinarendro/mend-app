# Handoff status

21 December 2026 · Product specifications, design studies and existing prototype

## What the review established

The [demo](../design/Mend-Prototype.html) contains seven independent scenarios with fictional records. It demonstrates the agreed direction and key navigation. It stores changes in the open page. Restart resets one scenario. Reload resets everything. Local storage security, biometrics, backup files, permission prompts and reminder delivery are not implemented as native functionality in the demo.

| Earlier concern | Current result |
|---|---|
| A large time group buried the practice | Two due plans, the unchanged cue and journal access remained visible in the compact After work example. More items open in the day view. |
| Low energy changed the cue and Drained suppressed content | The same practice reminder survives all four levels. Rendering checks covered 42 practices in seven scenario fixtures, including repeat logs, pinned notes, prompts and weekly counts. Explicit pauses remain independent. |
| Delaying an answer could be mistaken for consulting | The example keeps the decision open until both can discuss it. The obsolete alternative was removed from the catalog and embedded demo data. |
| Several entries became hard to scan | Reviewed one and four observations, adjacent minutes, a crowded day, a day with writing alone, list correction and Undo. The four water levels share clear labels on Today and in the sheet. |
| Earlier answers were hard to reach | Browser walkthroughs reached an earlier week, read a past day before editing and skipped empty dates. Corrections remain attached to the original day. |
| Notification permission might block use | The simulated denial path kept manual logging available. Transition preview used generic text and allowed dismissal without an entry. |

These were prototype walkthroughs and fixture checks. They establish no participant results, clinical outcomes or Android release readiness.

## Native evidence status

| Scope | What exists | What is pending |
|---|---|---|
| [Engineering cases](TESTING_STRATEGY.md#engineering-coverage-map) | 17 database, 8 state, 14 notification and 6 workflow scenarios assigned to test environments | All 45 await implementation and execution. |
| [Product journeys](TESTING_STRATEGY.md#six-candidate-journeys) | 15 top-level acceptance cases grouped into six journeys | All six need an installed signed candidate. |
| [Release decision](DEFINITION_OF_DONE.md) | Decision criteria, evidence fields and repair procedure | Hold until the candidate and its supporting evidence exist. |

Link and catalog validation checks documentation consistency only. Record actual device results against their build and fixture when available.

## M1 implementation progress · 23 December 2026

The owner deferred Android evidence to begin M1 with synthetic data. [M0 remains open](M0_FOUNDATION.md#23-december-2026-decision). The following host checks cover parts of the acceptance scenarios. Device acceptance remains pending.

| Scope | Host evidence | Pending |
|---|---|---|
| E2a · App shell | F01 repository and screen smoke checks cover skipping setup without selecting a practice. Runtime-gate tests cover withholding the snapshot before opening storage, failed opens and retry, publishing after persistence, overlapping writes and foreground refresh failure and ordering. | Installed navigation, permission-free use, accessibility, lock and lifecycle checks. Host gate tests do not establish native protection. |
| E2b · Practice discovery | F02/D09 SQLite checks cover confirmed replacement, stale selection rejection and preserved periods. Catalog tests cover explicit suggestions, deduplication and safety filtering. Screen smoke checks cover read-only initial discovery, starting a free slot and cancelling then confirming a fourth choice. | Installed discovery, editing, restart and history behavior. |
| E4a · Day choices and pauses | F04 tests cover date-scoped overrides and general windows. F05b tests cover independent pauses and cue suppression. Screen smoke checks cover ending one pause independently and hiding the cue when the cached day is stale. | Installed day changes, pause and Help behavior. Future plan and reminder interactions remain unverified. |
| M1 handoff boundaries | Six screen smoke tests cover skip, initial discovery, free-slot start, fourth-choice cancellation and confirmation, independent pause endings and stale-day cue hiding. | Plan and Note capture routes and backup restore remain entry points only. Editing, saving and restore flows belong to later milestones. |

These tests use host SQLite and mocks. SQLCipher, Android storage, privacy and release checks remain pending. No device acceptance or pilot readiness is established.

## E3a · Plans and routines · 26 December 2026

Host and browser checks passed with synthetic records. The tested working tree was based on `7a59f660330dfa18fabbeb02d4cb8161f27bf52894a2e79ace35188f86cbfb2e` and contained uncommitted changes. The source fingerprint was `267189478181803ab17b308c7957b80ea5eb41862d07da67513479c9e9246fc6`. The same fingerprint was checked in the clean-install snapshot and the browser checkout. It covers tracked and non-ignored new files under `src` and `scripts/verify-ui`, plus the app and dependency configuration files listed below.

| Scope | Observed evidence | Remaining evidence |
|---|---|---|
| Repository and migration | Host SQLite tests cover explicit outcomes, retry receipts, stale edits, rollback, moved occurrences, future edits and bounded promise catch-up. The 11 plan repository tests also passed with `TZ=America/New_York`. | Installed SQLCipher migration, restart and catch-up remain unverified. Repeat D10 with a recurring promise moved across midnight, future edits and interrupted catch-up on Android. |
| Navigation and editing | Host Expo Router tests cover Add to Plan and return to the originating tab, dirty-editor removal, and Plans to a plan detail, marking kept and returning to Plans. The outcome call uses the opaque occurrence reference and revision. | Check native navigation, system Back, keyboard, focus and accessibility on Android. |
| Browser review | Chromium `158.0.8127.0` passed 13 scenarios, including the nine M1 cases. Plans and editor were reviewed at 390 × 844 with scale 1 and 320 × 640 with scale 1.4. Interactions covered date navigation, title validation, an occupied time, discard, save and marking kept. Screenshots and the run manifest are in the ignored `test-output/ui/` directory. | Browser adapters and synthetic data do not establish native tabs, safe areas, system text scaling, TalkBack or persistence on a device. |
| Build checks | A clean `npm ci`, `npx --no-install expo install --check`, typecheck, lint, formatting and Jest passed. Jest reported 11 suites and 64 tests. Android Expo export produced a Hermes JavaScript bundle and assets. | No APK was built or installed for this check. Native encryption, privacy audit, offline launch and release readiness remain open under [M0](M0_FOUNDATION.md#23-december-2026-decision). |

The source fingerprint used the following command from the repository root.

```sh
git ls-files -coz --exclude-standard -- src scripts/verify-ui app.config.js app.json package.json package-lock.json tsconfig.json | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum
```

The Android export used `npx --no-install expo export --platform android --output-dir /tmp/mend-e3a-android-export`. It produced a JavaScript bundle only. E3a does not verify notification delivery, snoozing or native reminder reconciliation. E5a is next for Today grouping and stable ordering, including ties, Anytime, Later and unresolved promises across midnight. D11 and the full busy-day journey still require that work and the later reminder and Android checks.

## E5a · Today plan groups and Plans navigation · 26 December 2026

The checks below used synthetic records. The working tree was based on `3cd2381a31054ca5e9146cb09755300b9d81371be1b45c4210b84732f4034f96`. Its source fingerprint was `b0d46b059f5808ab87691a5509c46d8ea3d801c1ccb23a1ffddf08a02d8d171d`, using the E3a command above. The browser run manifest records the base revision and whether the working tree was changed.

| Scope | Observed evidence | Remaining evidence |
|---|---|---|
| Projection and storage | F04, F07 and D10/D11 host cases cover stable promise-first ties, distinct occurrences, Anytime, Later, explicit outcomes, earlier unresolved promises and bounded catch-up. Fixed instants in different zones retain their original date and wall-time labels. Tests cover the inclusive 60-minute provisional lookahead and a daylight-saving gap requiring review. | Verify SQLCipher migration, restart and actual time-zone changes on Android. The 60-minute lookahead remains a design assumption for usability review. |
| Route and screen state | Host Expo Router tests cover Today to Plans, selecting another date, switching to Today and reopening the original day. Screen tests reject a stale prior-day read. The browser checks direct plan details and Back, the earlier-open route, completed items and editing. | Verify native tab state, system Back, focus and scroll restoration on an installed device. |
| Browser review | Chromium `158.0.8127.0` passed 16 scenarios plus interactions at 390 × 844 with text scale 1 and 320 × 640 with scale 1.4. The busy fixture has four same-time plans, two promises, a later timed preview, Anytime, Later, Done and an earlier open promise. The contact-pause fixture hides the active contact cue while keeping plans available. Enlarged text requires scrolling to reach the day and earlier-open links. The After work hero heading has 10.42:1 contrast against its solid surface and the artwork sits below it. | Browser tabs and image rendering use host adapters. Verify Android system font scaling, TalkBack, safe areas, native tabs and artwork on a device. |
| Host and export | A disposable copy passed `npm ci`, `npx --no-install expo install --check`, typecheck, lint, formatting and Jest with 13 suites and 76 tests. `npx --no-install expo export --platform android --output-dir /tmp/mend-e5a-android-export` produced a Hermes bundle and assets. | No APK was built, audited or installed for this check. Release and native privacy checks remain open under [M0](M0_FOUNDATION.md#23-december-2026-decision). |

The browser screenshots and manifest are in the ignored `test-output/ui/` directory. The four evidence images are `evidence-today.png`, `evidence-plans.png`, `evidence-today-large-text.png` and `evidence-today-practice.png`. The Plans image shows the top of the day opened from Today. The practice image is scrolled to show the earlier-open link and compact cue together.

The [Expo guidance](REQUIRED_SKILLS.md) informed the native route wrappers, virtualized Plans list and shared theme tokens. The [Vercel navigation rule](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills/rules/navigation-native-navigators.md) supports the existing native tabs and stack. The [native UI checklist](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/dfb47a4fd6861a50da10e1591ea78d74fe583e1b/.claude/skills/ui-ux-pro-max/references/pro-rules.md) informed the contrast, touch target and accessibility review. Browser checks leave native accessibility verification pending.

## E6a · Daily journal and optional guidance · 27 December 2026

The journal is available from Today and Notes. Each local date has one editable journal. The editor keeps the opening date and zone and saves only after content is entered. Restarts recover committed autosaves. Uncommitted edits are retained for retry while the protected session is open. Earlier dates open for reading before editing. The browser uses synthetic, in-memory records and source screen components.

The checks started from `f94b76e2537dff7163937b807a22ae389df3efbfb1530ff25a34219c146eb6ad`. The tested source fingerprint is `1f0896d74a939b0e4a3f1f1dd9f55d89c998481b262f329837563bd8cddce98a`, using the E3a command above. The browser manifest records the revision and working-tree state for each run.

| Acceptance scope | Observed evidence | Remaining evidence |
|---|---|---|
| Q157–159, Q161–165, F09, S03 | Focused editor tests cover blank input, debounce, concurrent changes, uncertain commits, explicit conflict resolution, and a marker created with resumed writing. SQLite tests cover one date, independent blocks, stale writes and atomic marker insertion. Router tests cover Today and Notes entry and return. | Verify installed keyboard, system Back, foreground transitions, time-zone changes and SQLCipher persistence. |
| Q211–213, Q217, Q219–220, Q228–234 | Guidance tests cover the 28 questions, 13 eligible and 15 context-only questions, all 42 main practices, five template previews, topic search, answer correction and removal, and pause filtering. SQLite tests cover selected template lines, saved wording, revisions, receipts and local-day boundaries. | Verify native screen reader focus, touch targets, large system text and keyboard behavior. Full weekly summaries and affected-week rendering remain outside this journal screen check. |
| Browser review | Chromium `158.0.8127.0` passed 16 existing scenarios and the journal interactions at 390 × 844 with text scale 1 and 320 × 640 with scale 1.4. Interactions covered blank opening, writing and reopening from both origins, question and template previews, cancellation, insertion and removal, check-in correction and removal, earlier reading and editing, marker editing and removal, failed save and Retry, and contact pause. The narrow template controls fit horizontally and the add action was reachable by scrolling. | Browser tabs, typography scaling, storage and navigation use host adapters. They do not establish installed Android behavior or accessibility. |
| Host and export | A clean `npm ci` installed 1,342 packages in a disposable copy. The Expo install check passed on retry after a socket hang up. Typecheck, lint, formatting and Jest passed with 17 suites and 115 tests, including 19 Router tests. The Android export produced a Hermes JavaScript bundle and assets. | The owner deferred APK and device checks. No APK was built, audited or installed. Native privacy and release evidence remain open under [M0](M0_FOUNDATION.md#23-december-2026-decision). |

The prototype uses a four-hour inactivity threshold for a time marker when writing resumes. A single proactive suggestion can appear after writing begins, with a local reservation for the date. Manual previews cycle through eligible questions and the neutral starter. Topic browsing is the deliberate route to context-only questions. The editor uses a 400 ms idle debounce and a 2 second maximum delay. These are implementation choices for usability testing.

The [Expo guidance](REQUIRED_SKILLS.md) informed the native route, shared theme and virtualized search lists. The [Vercel navigation rule](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills/rules/navigation-native-navigators.md) supports the native stack and tabs. The [native UI checklist](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/dfb47a4fd6861a50da10e1591ea78d74fe583e1b/.claude/skills/ui-ux-pro-max/references/pro-rules.md) informed labeled controls, minimum touch targets, visible selection and spacing.

The browser run writes screenshots and a revision manifest to the ignored `test-output/ui/` directory. The journal evidence images are `evidence-journal-populated.png`, `evidence-journal-write-preview.png`, `evidence-journal-earlier.png` and `evidence-journal-narrow.png`. The blank editor is also captured as `evidence-journal-blank.png`.

The Android JavaScript export used `npx --no-install expo export --platform android --output-dir /tmp/mend-e6a-android-export`. The approximately 3.2 MB Hermes bundle had SHA-256 `c65f931483e85499aff8930c3d0ec58fc7ddac56fe70908c7f3fa7770b449130`.

## E6a follow-up · Unified journal writing surface · 27 December 2026

The journal now presents prose, writing questions, time markers and saved check-ins in one bordered writing surface. Selecting a passage activates its text input in place. The blank surface accepts a tap near the bottom. The existing date and saving behavior remains in scope. Restarts recover committed autosaves. Uncommitted edits are retained for retry while the protected session is open.

The follow-up started from `092c1f4f5eca78d4acdf378a79f2b2989cf425fdd4f6f462668f1c9713583c59`. The source fingerprint was `bbedcfbbdfac6c09d268f891f5d39662f1ce34e0cc2173abbaeee18778a4aa26`, using the E3a command above.

| Scope | Observed evidence | Remaining evidence |
|---|---|---|
| Unified writing | Chromium `158.0.8127.0` passed the 16 existing scenarios and journal interactions at 390 × 844 with scale 1 and 320 × 640 with scale 1.4. The checks found one writing surface and one active journal textbox. They exercised editing earlier prose, continuing between check-ins, preserving order and text after removing a question or answer, and restoring selection after closing the writing menu. | Browser adapters do not verify native focus, selection, keyboard dismissal, scrolling or screen reader behavior. Verify those on Android. |
| Enlarged text | Long multiline text grew and shrank within the writing surface. The narrow journal and guidance controls passed the horizontal overflow check. The template action was reachable by scrolling. The capture blurred the input before taking the image. | Android system font scaling and the on-screen keyboard remain unverified. |
| Existing flows | Synthetic browser fixtures covered Today and Notes entry, reopening, previews and template selection, answer correction and removal, earlier-date reading and editing, time marker removal, failed save and Retry, and contact pause. | Host adapters and in-memory fixtures do not establish SQLCipher or lifecycle behavior. |
| Host and export | A disposable clean `npm ci`, typecheck, lint, formatting and Jest passed with 17 suites and 117 tests, including 21 Router tests. The online Expo install check timed out three times. `EXPO_OFFLINE=1 npx --no-install expo install --check` exited successfully with a dependency-validation reliability warning. The unchanged dependency manifests passed the online check at the base revision. | The offline result is limited. Native APK and device checks remain deferred. |

The Android JavaScript export used `npx --no-install expo export --platform android --output-dir /tmp/mend-m3-layout-android-export`. It produced a roughly 3.2 MB Hermes bundle with SHA-256 `e99a333acb224cb2c8171d3fc57d6ce80ccdaa49a374b9a477f940fb5a58d2e7`. No APK was built or installed.

The ignored `test-output/ui/` directory contains the run manifest and the refreshed images `evidence-journal-unified.png`, `evidence-journal-unified-large-text.png` and `evidence-journal-blank.png`. The populated image shows prose before and between two saved check-ins. All content is fictional.

## E4b · Capacity picker and daily chart · 27 December 2026

The Today picker records a private moment immediately. The daily journal shows the same events, with a compact centered single point or equally spaced chronological columns. Earlier days can be inspected and explicitly edited. Capacity does not change plans, cues or an existing pause.

The source was based on `ef22a76bda22257e747d0f90f97e377c67f451f96819772d7c3e077f278b5153`. The source fingerprint was `bc3f1cfafc03dba13093292b8195884fdc8aaec2b7e8ee17ed93942030167436`, using the E3a command above. The browser manifest records the revision and working-tree state.

| Scope | Observed evidence | Remaining evidence |
|---|---|---|
| Approved appearance | Compared the four water paths, fill colors, outlines, tiles, labels and ordering with [the picker reference](../design/Mend-Capacity-Picker.png) and [prototype](../design/Mend-Prototype.html). Compared the single and multiple plots with [the journal reference](../design/Mend-Journal-Dots.png). Four labeled rows align with the points, with no connecting lines. The single point is centered and the 6:05 and 6:06 entries remain separate. | Verify rendering of bundled SVGs and typography on Android. |
| Narrow layout and focus | The prototype's narrow values use a 5 dp tile gap, 13 sp labels and 14 dp sheet gutters. The capacity section uses matching 14 dp gutters on narrow Today screens. At 320 × 640 and 1.4 text scale, browser checks measure each label against its tile and confirm all four fit on one line. Keyboard focus remains visible. Pointer focus does not resemble a saved selection. | Browser text scaling and focus are approximations. Verify system font scaling, hardware focus and TalkBack on Android. |
| Behavior | Synthetic browser flows cover no-event today and past dates, the first save, repeated levels, Undo, optional writing, contact pause, unchanged plan order and cue, historical inspection, explicit correction and removal, and list access. Charts with 1, 4, 7 and 20 entries were checked at normal and enlarged text sizes. Crowded charts open at the newest end and allow scrolling to older entries. Load and save failures offer Retry. | Browser storage and navigation are in-memory adapters. SQLite, lifecycle, native gestures and system Back require device checks. |
| Placement and interaction | Q247 offers Add a thought immediately after a Today choice. In the journal, the path is to inspect a moment, choose Edit this moment and then Add a thought. The dark floating Undo message did not move the picker or plan action and did not cover the primary plan action in the checked viewport. A native React Native Modal hosts the custom illustrated picker with the existing Expo dependencies. | Check the toast against system navigation insets and verify sheet dismissal, keyboard and accessibility on a device. |
| Host and SQLite | A clean `npm ci` installed 1,342 packages. The online Expo compatibility check passed on the second attempt after a socket hang up. Typecheck, lint, formatting and Jest passed with 20 suites and 139 tests. Storage and migration tests passed 17 of 17 with `TZ=America/New_York`. V5 migration tests cover interrupted V4 upgrade rollback and preservation of M1, plans, journal blocks and receipts. Capacity tests cover equal-time IDs, retry receipts, midnight capture, stale changes, rollback, capacity-only history and unchanged pause, plan and prose records. | Host SQLite tests do not establish Android SQLCipher behavior or protected storage on a device. |

Chromium `158.0.8127.0` ran `npm run verify:ui` with `MEND_CHROMIUM_EXECUTABLE=/tmp/chromium`. The run included the 16 existing scenarios, journal interactions and capacity checks at 390 × 844 with text scale 1 and 320 × 640 with scale 1.4. The browser adapter uses the source components and synthetic records. The ignored `test-output/ui/` directory contains the manifest and evidence images. The four primary images are `evidence-capacity-today.png`, `evidence-capacity-single.png`, `evidence-capacity-multiple.png` and `evidence-capacity-large-text.png`. The additional `evidence-capacity-undo.png` and `evidence-capacity-today-large-text.png` show the floating feedback and narrow Today layout.

The Android JavaScript export used `npx --no-install expo export --platform android --output-dir /tmp/mend-e4b-frozen-android-export`. The approximately 3.2 MB Hermes bundle had SHA-256 `3c78302facbda8d6bf22bc9b969735c36a5d80b1de7fe83d11aaf5f5cba84a86`. No APK was built, audited or installed.

The [Expo and React Native guidance](REQUIRED_SKILLS.md) informed the custom labeled pressables, local image assets, shared theme, native modal and virtualized horizontal chart. The [native UI checklist](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/dfb47a4fd6861a50da10e1591ea78d74fe583e1b/.claude/skills/ui-ux-pro-max/references/pro-rules.md) informed touch target, label, focus and contrast review. No runtime network service or new UI dependency was added.

## E5b · Notes, search and explicit plan links · 27 December 2026

The owner approved a Journal filter chip alongside All, Pinned, Has a plan and the date and tag filter, and approved placing Add beside the three bottom tabs on Today, Plans and Notes. Settings remains deferred. The [Notes flow](../design/Mend-Notes-Flow.png) and [prototype](../design/Mend-Prototype.html) remain the comparison sources for the other interactions.

The working tree was based on `ca425cfbacb7104deac437b223264142a8428faf5d68d704a16bd5509cf8b8f3`. The tested source fingerprint was `e13b26890c94a00bc81814d79f045f5a6629cec7927c0ded65d30dab773a7352`, using the E3a command above. The disposable host snapshot had the same fingerprint. The browser manifest records the revision and working-tree state.

| Scope | Observed evidence | Remaining evidence |
|---|---|---|
| Storage and search | Host SQLite tests cover V5 to V6 rollback, preservation and search-key backfill. A 500-note fixture covers literal wildcard characters, Unicode case matching, a deep matching excerpt, date and tag filters, stable paging and three visible pins without duplicates. Journal answers and capacity values do not enter search or previews. | Measure lookup and concurrent-save latency with SQLCipher on Android. Verify upgrade and restart on a device. |
| Links and privacy | Tests cover duplicate saves, stale revisions, separate Today opt-in, unpin and archive, restoration, empty or archived journal source rejection, and rollback of plan creation and link insertion. Closed one-time plans cannot receive a new link. Ongoing recurring plans can be linked between occurrences without generating a new one. Unlink and archive leave the schedule intact. | Verify native lifecycle, screen-reader focus and private surfaces on Android. |
| Browse and navigation | Router tests cover Add from each tab, return to the origin, note and journal detail, archived notes, plan source validation and unlink retry. Browser interactions cover 500 synthetic notes, search and date and tag filters, paging and scroll return, archive and restore, journal entry, capture, pin opt-in and plan linking and unlinking. | Verify native tab layout, system Back, keyboard, focus restoration, scrolling and accessibility on Android. |
| Browser review | Chromium `158.0.8127.0` passed `npm run verify:ui` with 16 existing scenarios and the journal, capacity and Notes interactions. Notes browse, search, filters and detail were reviewed at 390 × 844 with text scale 1. At 320 × 640 with scale 1.4 the five chips wrap, Journal and Add remain reachable, and the list scrolls to the remaining pins. | Browser adapters and in-memory fixtures cannot establish native text scaling, safe areas, TalkBack or persistence. |
| Host and export | A clean `npm ci --offline --no-audit --no-fund` installed 1,342 cached packages. `npx --no-install expo install --check`, typecheck, lint, formatting and Jest passed with 23 suites and 170 tests. The Notes and migration tests passed 22 of 22 with `TZ=America/New_York`. The Android Expo export produced a 3.3 MB Hermes bundle and assets. | The owner deferred installed Android, APK and audit checks. No APK was built, audited or installed. Native privacy and release verification remain open under [M0](M0_FOUNDATION.md#23-december-2026-decision). |

The browser writes screenshots and its run manifest to the ignored `test-output/ui/` directory. The Notes evidence images are `evidence-notes-browse.png`, `evidence-notes-search.png`, `evidence-notes-filtered.png`, `evidence-note-detail.png` and `evidence-notes-large-text.png`.

The Android JavaScript export used `npx --no-install expo export --platform android --output-dir /tmp/mend-e5b-android-export`. The Hermes bundle SHA-256 was `849c0aacf49680621455e04991d3c2185ddab08e797bd41e1005ed10fe4b17b7`.

The [Expo guidance](REQUIRED_SKILLS.md) and [Vercel navigation rule](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills/rules/navigation-native-navigators.md) informed the shared tabs and native stack routes. The [Vercel list rule](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills/rules/list-performance-virtualize.md) informed list virtualization. The [native UI checklist](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/dfb47a4fd6861a50da10e1591ea78d74fe583e1b/.claude/skills/ui-ux-pro-max/references/pro-rules.md) informed labels, touch targets and enlarged-text review.

## E3b.1 · Android reminder feasibility and APK · 28 December 2026

The single-slot Android feasibility adapter prepares an inexact alarm and checks the delivery snapshot, clock, quiet hours and permission at receipt. The snapshot contains no plan or journal text. The adapter is not connected to the user interface. It does not establish general scheduling, reboot recovery, snoozing or notification delivery. See the [device trial procedure](REMINDER_PROBE.md).

The audited source was `bd0d2e8cce099f0346de4fb3991c197855882d74b401c663127806ee5defd287`. The earlier E3b.1 revision was no longer available in the checkout. The narrow feasibility functionality was reconstructed in this revision. The APK covers this revision only. Subsequent workflow changes were verified separately and did not produce a second APK.

The pinned [Expo module configuration guidance](https://github.com/expo/skills/blob/759923e0f388dbdab41d014a47fbf87a74bf6621/plugins/expo/skills/expo-module/references/module-config.md) informed local Android autolinking. The [Vercel native dependency rule](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills/rules/monorepo-native-deps-in-app.md) informed keeping native module code in the app's local modules directory.

| Check | Result |
|---|---|
| Host | Clean `npm ci`, typecheck, lint, formatting and Jest passed. Jest reported 23 suites and 170 tests. `bash scripts/check-reminders.sh` passed 19 Java gate checks and 3 manifest test cases. |
| Expo compatibility | An earlier online check passed on the same revision. The final online `npx expo install --check` failed with `socket hang up`. The diagnostic build retained the unchanged lockfile. The final online check remains unverified. |
| Android tools | Node 24.24.0, npm 11.21.3, JDK 21.0.13.1, platform 37.0, build-tools 37.0.0, NDK 27.1.12297006 and CMake 3.22.1 were used. The SDK installer accepted only `android-sdk-license` for the pinned packages. |
| Release-like build | `scripts/build-cloud-apk.sh` completed clean prebuild and disposable signing preparation. The canonical `./gradlew :app:assembleRelease --no-daemon --console=plain --max-workers=2 -PreactNativeArchitectures=arm64-v8a` completed in 17m 13s with 828 tasks executed. |
| APK audit | `scripts/audit-apk.py` passed the application ID, privacy and backup rules, private reminder receiver, embedded bundle and disposable signer checks. The native ABI was `arm64-v8a`. An independent recheck verified the APK signature, embedded bundle, ABI and reminder manifest. No instrumentation was present in the normal APK. |
| Device | A separate test-only probe was compiled and signature-verified with its own disposable signer. The matching app and probe pair still needs to be built for the device trial. Neither APK was installed. Actual alarm delivery, quiet-hour suppression, process death, power behavior, SQLCipher and offline restart remain unverified. Follow the device procedure before claiming delivery. |

The audited artifact was `mend-bd0d2e8cce09-20261228T025530Z-10.apk` with SHA-256 `cb1a1ebbcac10f5d2f9928ab57883d9aff91c3e2237d513429d4153f35b3181d`. The artifact and signer are excluded from Git. The build log recorded the disposable signer match before cleanup. The signer is unsuitable for pilot or production distribution.

The successful Cloud run used a disk-backed `MEND_WORK_ROOT`, `MEND_KEEP_FAILED_BUILD=1` and CPU affinity to two available CPUs. Its scoped Gradle profile used `org.gradle.jvmargs=-Xmx2048m -XX:MaxMetaspaceSize=768m -XX:ActiveProcessorCount=2`, `kotlin.daemon.jvmargs=-Xmx512m -XX:ActiveProcessorCount=2` and `org.gradle.parallel=false`. Child Java processes used `-XX:ActiveProcessorCount=2` with the managed proxy and private CA trust store. Native compilation used `CMAKE_BUILD_PARALLEL_LEVEL=2` and `MAKEFLAGS=-j2`. These settings were used together and their individual necessity was not established.

Earlier attempts encountered a Maven connection failure, an unexpectedly disappeared Gradle daemon and an explicit R8 `OutOfMemoryError: Metaspace` with the 384 MiB metaspace profile. The successful retry resolves the build failure for this artifact. It leaves the installed-device checks and the final live Expo check open.

### Workflow verification

The workflow update passed shell syntax checks, a live `scripts/setup-cloud-android.sh` run with the pinned tools installed, and a separate live `scripts/check-cloud-android.sh` preflight. The checks passed 19 Java assertions and 10 Python tests. A stubbed build wrapper also checked relative paths, resource arguments, failed-build retention, the archived audit and ABI validation. The stubbed run did not compile an APK. The audited APK remains the one built from `bd0d2e8`. No second APK was built for the workflow update.

## Protected storage startup correction · 28 December 2026

The owner reported that the audited `bd0d2e8` APK displayed the protected storage unavailable screen after uninstalling the older app and installing this build. The source for that APK passes SQLite's Android default directory as a bare absolute path to Expo FileSystem. In the installed dependency, the Android `exists` path reaches `java.io.File(URI.create(...))`, which requires a file URI. A Java 21 reproduction rejected the bare path with `URI is not absolute` and accepted the corresponding file URI. This source-level failure occurs before the SQLCipher probe or key provisioning. No device stack trace was collected to establish that this was the only failure.

The correction converts the directory to an escaped file URI for existence checks. SQLite still receives its original database name and directory. The existing marker and key checks remain in force, and ambiguous storage stays closed. The correction performs no data reset, key replacement or recovery. A fast failed manual retry keeps the existing opening screen visible for at least 500 ms before returning to the existing error copy. Initial opens and successful retries proceed without an added delay.

The storage and retry correction landed in `3861b4c`. The build source is `54815a589e5fe3fb10a603d54e012d89238d609b05b92fd75f2371170a8f281d`. The follow-up rejects invalid build variants before looking up Git metadata, including in a Git-free archive. Its scoped test passed in that archive. The E3a fingerprint command produces `ba58b0e527dff082e7a01ebb92b02ccf79f8e37f4a0357d4e058f27ca0a7ec04`.

| Check                   | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storage host tests      | Four Jest suites passed, 20 tests. The new native-boundary mock rejects bare paths and covers fresh provisioning, opening a ready store, reserved URI characters and four ambiguous states without key or marker writes. Existing migration tests cover supported versions and rollback.                                                                                                                                                                                                 |
| Retry host tests        | Two Jest suites passed, 10 tests. Tests cover the minimum feedback interval on fast failure, no extra delay on slow failure and the existing storage gate.                                                                                                                                                                                                                                                                                                                               |
| SQLCipher host probe    | The bundled SQLCipher amalgamation was compiled on the host with the Expo codec and OpenSSL flags. SQLCipher 4.17.0 returned `cipher_version` for memory, fresh and reopened databases before key application. A synthetic v1 schema, foreign keys, integrity check and keyed reopen succeeded. The on-disk header was not the plaintext SQLite header. This does not verify Android SQLCipher or device Keystore behavior.                                                              |
| Host checks             | Typecheck and targeted storage lint and formatting checks passed. Four focused startup, storage and Router suites passed 53 tests. The canonical retry passed the Expo install check, 25 Jest suites with 180 tests and 13 Python tests. The initial run found that invalid variants were rejected after Git lookup in a Git-free archive. The follow-up moved rejection earlier and its scoped test passed in the archive.                                                              |
| Android build and audit | Clean prebuild and `assembleRelease` completed in 17m 59s with 828 tasks executed. The APK audit passed application ID, privacy rules, embedded bundle and disposable signer checks. The ABI is `arm64-v8a`. The verification variant uses application ID `dev.mend.foundation.verification` and label `Mend Verification` with the same app screens. Its separate application ID allows installation alongside the earlier build, whose disposable signer is unavailable for an update. |
| Browser                 | A clean run at `3861b4c` used the same app inputs as the build source. Chromium 158.0.8127.0 passed 16 scenarios and 18 interaction groups using synthetic screen and Router adapters, with 320 × 640 and 390 × 844 viewports and text scales 1 and 1.4. The disposable run manifest was `/tmp/mend-startup-ui-check/test-output/ui/run.json`. The harness bypasses the startup provider, so it does not verify native startup or the retry screen.                                      |
| Device                  | Installed testing of the corrected build remains pending. The earlier APK cannot establish startup, persistence or retry behavior for this revision.                                                                                                                                                                                                                                                                                                                                     |

The audited artifact is `mend-verification-54815a589e5f-20261228T081057Z-7.apk` with SHA-256 `c0d348a46dd69370d02693b70867b9494d5c189b4cd0155fae1841f1417d42de`. The artifact and disposable signer are excluded from Git. The signer is unsuitable for pilot or production distribution.

## E3b · First explicit plan reminder · 28 December 2026

The owner approved exact timing for explicitly timed plan reminders and removal of Mend quiet hours for v0.1. The first slice supports a future, explicitly activated one-time plan reminder. Existing saved preferences remain dormant until activated. Android exact-alarm special access is separate from notification permission. Generic notifications contain no private plan or journal text. Android DND and channel settings govern interruption. Paused, expired and denied requests retain the plan and show an appropriate inactive status.

The tested app and browser source was `61b0ea3c26c4303762f82c138029bf2c1a93bff4b8aa0461c90b19049aebb9e0`.

| Scope | Observed evidence | Remaining evidence |
|---|---|---|
| Host | Live Expo compatibility, TypeScript, lint and formatting checks passed. Jest passed 27 suites and 191 tests. Reminder checks passed 39 Java assertions and 20 Python tests. | Host fixtures cover rules and storage boundaries, not Android delivery or real permission prompts. |
| Browser | Chromium 158.0.8127.0 passed 16 scenarios and 18 interaction groups at 390 × 844 and 320 × 640 with normal and enlarged text. The viewed Plan editor screenshots matched the provisional images. The clean source manifest is in the private `ui-61b0ea3c26c4.DHaQvTXL` evidence directory. | Browser adapters do not verify Android permission screens, native navigation or notification display. |
| Android build | Clean verification-variant build completed in 20m 58s with 828 Gradle tasks. The APK audit passed for `arm64-v8a`. The artifact was `mend-verification-61b0ea3c26c4-20261228T135234Z-6.apk` with SHA-256 `fda518929a84de4651f65e3fda619f27d6f985eb10f124b08aa457971931ef3f`. | No installed-device result was observed. Verify the real in-Mend flow, system permission and Settings returns, closed-process delivery, denial, revocation, pause, expiry and cancellation. Record registration, receiver invocation and visible display separately. |

The verification signer is disposable and unsuitable for pilot or production distribution. Broader recurrence, grouping, snooze and recovery remain planned. See [the delivery contract](../architecture/NOTIFICATIONS.md) and [device checks](NOTIFICATION_TESTS.md#first-feasibility-check).

The user later reported that the notification from the `61b0ea3` verification APK appeared at the selected reminder time. No separate deadline notification was expected. The report does not establish the OS version, app process state, timing precision or revocation behavior.

## Due-relative plan alerts

The working tree based on `6d722a2` passed the lockfile installation, live Expo compatibility, TypeScript, lint and formatting checks. Jest passed 28 suites and 206 tests. `scripts/check-reminders.sh` passed 39 Java checks and 20 Python tests using the retained JDK.

`npm run verify:ui` passed with Chromium 158.0.8127.0. The review covered the existing flows and reminder selection, custom validation, cancellation, removal, date rollover, moving a plan and editing its reminder. The picker and Custom screenshots were inspected at 390 × 844 with normal text and 320 × 640 at 1.4× text. The local evidence directory is `mend-ui-artifacts/relative-final`. The browser manifest identifies the working tree as changed. These checks do not establish Android permission behavior or delivery for the new change.

The private preview build used artifact revision `9b267cac6ae12a07f795988d5c1b46610c41977cb5b76f87130ba795f307c8d9`. It produced `mend-verification-9b267cac6ae1-20261228T181839Z-5.apk` with SHA-256 `3afcb0f8ae97f9809a28cc4339a9b26500410f950444371ca5ecb699b45f667b`. The APK audit passed for `dev.mend.foundation.verification.reminderpicker`, the disposable signer, privacy restrictions, embedded bundle and `arm64-v8a`. The committed-source run passed 206 app tests and 16 browser scenarios with 19 interaction groups. Browser evidence is in `mend-ui-artifacts/ui-9b267cac6ae1.RKUyZHSK`. Installed Android checks for the new picker and delivery remain pending.

The owner reported “Works” after being asked to test reminder rescheduling on the private preview APK. This report covers the requested reschedule check only. Other installed Android checks remain pending.

## M5 review and responsive navigation

The preview attempt logged as `34293f0` stopped during browser verification at `today-320x640-1.4` because header elements overflowed horizontally. Android generation did not run and the attempt produced no APK. The shared header now wraps its actions at narrow widths. The baseline browser rerun passed the existing scenarios and interactions at 390 × 844 with normal text and 320 × 640 with 1.4× text. The local log is `/tmp/mend-m5-baseline-ui2.log`. Native text scaling and navigation remain unverified.

The M5 working tree passed TypeScript, ESLint and formatting. Jest passed 34 suites and 249 tests. The reminder host checks passed 67 Java checks and 21 Python tests. The review tests cover migration rollback, original answer corrections, explicit plan unlinking, dated impression context, command retries and historical pagination. These are host results. Android packaging is deliberately deferred at the owner's request.

The final browser run passed 16 scenarios and 20 interaction groups using Chromium `158.0.8127.0`. At 390 × 844 with normal text and 320 × 640 with 1.4× text, the review covered source correction, linked plans, impressions, history, practice selection, empty states and suppressed contact suggestions during a pause. Screenshots and the working-tree manifest are in `/tmp/mend-m5-safety-final`. Native accessibility, storage and device behavior remain unverified for M5. At that stage the timing-adjustment preview and acceptance workflow remained pending. F10b is now deferred until after personal daily use and feedback.

## M6 personal readiness

The working tree is based on `1f2c5cd`. The earlier 281-test run belongs to a previous workspace and does not certify this reconstruction. The current focused portable, repository and migration suites passed 19 tests. They cover typed round-trip, staging rollback, destination safety, legacy intent migration and review flags. The native host checks passed 1,079 Java checks and 21 Python tests. The index tests cover candidate bounds and legacy state classification. They do not exercise Android Keystore or AtomicFile.

The focused browser run used Chromium `158.0.8127.0` at 390 × 844 with normal text and 320 × 640 with 1.4× text. It passed the synthetic app-lock settings, export warning, staged preview, cancellation, replacement, deletion confirmation and setup import flows. Evidence is in `/workspace/scratch/9ee8375d92e7/mend-m6-ui-rebuilt-final`. The browser uses synthetic adapters. Physical Android authentication and credential fallback, document providers, SQLCipher, installed upgrades, lock lifecycle and alarm cancellation remain unverified.

## Personal daily-use decision

The owner elected to defer the My week timing suggestion workflow (F10b) until after personal daily use and feedback, and to skip a separate M6 device-verification APK. Manual plan editing remains available. A daily-use build does not establish installed-device verification or release clearance. Physical Android checks remain pending, including authentication and credential fallback, document providers, encrypted storage and recovery, installed upgrades, lock lifecycle, alarm cancellation and the applicable [release checklist](DEFINITION_OF_DONE.md). Earlier reported device observations retain their original scope.

The scope change is documentation-only. The pinned [Expo overview and Vercel React Native guidance](REQUIRED_SKILLS.md) were reviewed. The existing offline native architecture and device verification requirements remain unchanged.

## Daily-use build evidence and publication policy

The owner-signed `--ui` build for source `57b396b10c6ace86918c16066f2fdda3468752ab9ba1f65c7517edc24295527e` (tree `4b6e65b7a0235fdee592d63c3ec0ac08333528f28b4b9953c3bec98891e0ffd7`) passed the strict host checks, Android release build and owner signing and privacy audit. Jest passed 37 suites and 269 tests, reminder checks passed 1,079 checks, and Python passed 29 tests. Chromium 158.0.8127.0 passed 16 scenarios and 21 interaction groups at 390 × 844 normal text and 320 × 640 at 1.4× text. The browser manifest recorded the clean source revision. Installed-device checks remain pending.

The subsequent publication policy update changes documentation and two build-script messages only. No tests or builds were repeated for those changes. The earlier evidence applies to the source above. Build and audit the installable APK from the verified merged main revision.

## Open validation questions

| Review area | What remains uncertain |
|---|---|
| Recall | Can someone name the action after closing the app on a busy day? Does the practice reminder get noticed below multiple plans? |
| Discovery | Do the six groups and search terms help users find the desired behavior among 42? Are additional local synonyms needed? |
| Comprehension | Can a person tell which writing is private prose, which check-in affects My week and how to correct a date? Do they understand that another tap saves a new moment? |
| Editorial | Verify all 42 cue and question pairs, including boundaries, manual-only content and non-applicable choices. Refine example copy and ranking with consented feedback. |
| Exact interaction details | The lead time for surfacing upcoming plans, inactivity threshold for writing timestamps, prompt rotation and precise typography at larger sizes remain testable choices. |
| Native feasibility | SDK and library revisions, encryption and key handling, backup and recovery, notification scheduling and reliability, accessibility, large text, device lifecycle and release network restrictions need physical Android validation. |

The [usability plan](../design/USABILITY_TEST_PLAN.md), [acceptance cases](../product/ACCEPTANCE_CRITERIA.md), [test strategy](TESTING_STRATEGY.md) and [release checklist](DEFINITION_OF_DONE.md) describe how these checks will be evaluated. The existing [delivery plan](IMPLEMENTATION_PLAN.md) and [backlog](BACKLOG.md) are reference documents only.
