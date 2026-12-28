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
