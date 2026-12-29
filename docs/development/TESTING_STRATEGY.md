# Test strategy

The browser [walkthrough](VALIDATION.md) and component renders provide design evidence. Installed Android checks require separate evidence. Use synthetic fixtures in all verification, including upgrade and recovery. Record one result against multiple IDs when the same exercise genuinely checks each expected result. Keep distinct assertions visible.

## What runs where

| Method | When | What it establishes |
|---|---|---|
| Jest with injected clock, zone, permissions and IDs | Every app PR | Recurrence, ordering, grouping, pause precedence, question eligibility, date boundaries and summaries. Compare all four capacity values with identical inputs. |
| React Native Testing Library with deferred repository responses | Every relevant screen change | Accessible names, user actions, draft races, loading and error states. Run the same fast suite locally. |
| Host Expo Router tests under `npm test` | Changes to routes, guards or navigation | Check route destinations, guards and navigation state in the host environment. |
| Browser source-component review with `npm run verify:ui` | Changes affecting screens, navigation or actions, text, layout, theme, assets or accessibility | Inspect fixture screenshots and exercise affected entry and Back flows. Record viewport, text sizes and artifacts using the [visual review procedure](WORKFLOW.md#visual-and-navigation-review). |
| Android integration tests using disposable app data | When the affected adapter lands or changes, again at M6 | Real SQLCipher, migration and recovery behavior, key access, receiver decisions and lifecycle. Test-only failure controls stay out of the signed pilot artifact. |
| End-to-end journeys on an installed app | Start manually. Automate the stable, repeated paths by M6 where useful. | Routing, persistence across screens and upgrades. Use the six journeys below. |
| Physical phone and human review | Before pilot and after signing, permissions, safety or UI changes | Offline launch, lock and recents, actual notification delivery, TalkBack, large text, perceived pressure and comprehension. |
| Local verification and artifact inspection | Commission checks, then inspect each candidate | Build inputs, correct identity and signing, absence of prohibited permissions, packaged assets and transfer exclusions. |

[Expo Jest](https://docs.expo.dev/develop/unit-testing/) mocks native SDK behavior. [React Native testing guidance](https://reactnative.dev/docs/testing-overview) explains the limits of component tests. Follow the [repository guidance](REQUIRED_SKILLS.md) for the native client, derived state, navigation and virtualized lists. Use [Maestro](https://docs.maestro.dev/get-started/supported-platform/react-native) locally only for stable journeys. Browser renders and host router tests cannot establish system Back, native tabs, keyboard behavior, system font scaling, TalkBack, safe areas, SQLite or app-switcher privacy on an installed Android build.

## Engineering coverage map

All 45 technical cases have one primary assignment below. The source documents retain their full assertions. A case spanning multiple layers needs the additional evidence in the last column before it passes. Start when the relevant feature exists. M6 completes the integrated checks.

| Cases | First milestone | Primary method | Additional proof |
|---|---|---|---|
| C01, C02, C03, C04, C05 | M0 | Disposable local checkouts and clean builds | Include failing fixtures and missing evidence. Recommission after toolchain changes. |
| D01, D02, D03 | M0 | Android storage integration | Repeat after cold restart. Keep missing-cipher and interrupted-upgrade exercises in isolated builds. |
| D04 | M0 | Artifact and physical privacy audit | Repeat after native changes and when export exists. |
| D05 | M0 | Android transfer fixture | Repeat with all record kinds on a second clean installation at M6. |
| D09 | M1 | Repository integration | Exercise cancelled and confirmed practice swaps through the UI. |
| D10, D11 | M2 | Clock-driven rules | Confirm stable slot identity after reopening and changing a series. |
| D12, D13 | M3 | Transaction and editor integration | Test a second entry route, repeated timestamps and question limits after restart. |
| S01, S02, S03 | M3 | Component tests with delayed writes | Verify retry receipts in SQLite. Complete ordinary note coverage at M4 and review effects at M5. |
| D14, S04 | M4 | Search fixture and delayed query tests | Profile 500 notes on a phone. Check returning to the original scroll position. |
| D15, S05 | M4 | Adapter failure injection | Confirm recovery keeps the plan and one eligible delivery request. |
| N01, N02, N08, N09 | M4 | Physical Android system controls | Exercise denied permission, muted channel, reboot, force-stop and power restrictions separately. |
| N03, N04, N05, N07, N10, N14 | M4 | Fake clock and grouped-slot tests | Confirm an actual grouped tap, contact pause, transition, travel and overdue delivery on Android. |
| N06, N11, N13 | M4 | Native receiver and interruption tests | Closed-app positive and suppressed controls, locked tap and stale publication race. |
| D16, D17, S08 | M5 | Historical fixtures and query refresh | Recompute after correction. Repeat old-version import at M6. |
| D06, D07, D08, S06, S07, N12 | M6 | Isolated Android failure and lifecycle tests | Observe cancellation, lock, late callbacks, replacement and restart after deletion. |
| C06 | M6 | Local release exercise | Verify the exact signer, synthetic predecessor upgrade and fresh installation. |

Source cases · [Verification and signing](WORKFLOW.md#commissioning-checks) · [Database](DATABASE_TESTS.md) · [Editor and state](../architecture/STATE_MANAGEMENT.md#acceptance-checks) · [Notifications](NOTIFICATION_TESTS.md).

## Six candidate journeys

Run against the candidate with disposable records. Start each journey in a known state. Each row covers the named [product acceptance cases](../product/ACCEPTANCE_CRITERIA.md), including their detailed Q scenarios as applicable. The product requirements remain authoritative.

| Journey | Cases | Exercise and observable result |
|---|---|---|
| J1 · First day | F01, F02 | Start offline, skip optional questions, decline reminders when offered, add three practices, cancel a fourth and then confirm a swap. Reopen. The cue and saved practices survive. Help remains reachable from each tab. |
| J2 · Busy day | F03, F04, F07 | Schedule four simultaneous items including a recurring promise. Leave a situational cue absent. Change day type, snooze one reminder and mark the promise kept. Two rows plus a count stay consistent with Plans. No invented miss or shifted deadline. |
| J3 · Tired and needing space | F05, F05b, F11 | Log Enough then Low, including a repeated tap and Undo. Confirm the cue and promise remain. Pause contact with a private transition pending. Tap an old alert after an edit. No contact nudge, private preview, stale action or automatic journal entry. |
| J4 · Find a remembered detail | F06, F08 | Save a synthetic note with a double tap. Find it among 500 notes, cancel plan creation and reopen. One note, no extra plan or reminder. Check pinning and explicit Today opt-in separately. |
| J5 · Edit a past week | F09, F10 | Skip reflection after a difficult moment. Review a capacity-only week and confirm no evidence. Add writing and an explicit answer, switch practice and correct the original date. Only the relevant summary changes. |
| J6 · Move and clear data | F12, F12b | On a disposable profile, cancel export, export synthetic JSON, reject malformed input and cancel a valid preview. Then restore on a clean target, verify schedule review and confirm Delete all. Relaunch and try an old alert. The app is empty and the independent file survives. Remove test exports afterward. |

F10b timing suggestions are deferred until after personal daily use and feedback. If implemented later, test preview, cancellation and explicit save separately. They are outside the v0.1 candidate journeys.

Automate J1, J2 and J5 first once the screens settle. Use controlled clocks for scheduling logic. Keep real OS delivery in the Android suite. Perform J3, J4 and J6 with a human on the candidate to check safety, accessibility, permission dialogs, system picker behavior and wording. Never run destructive tests on an installation containing personal history.

## Device and evidence rules

- Start with the intended pilot phone plus emulators for the oldest supported Android version, Android 13 permission behavior and Android 15 or later. A separate clean emulator can exercise a second install. For actual device transfer claims, verify on a second physical target. Test restrictive power management on available hardware. Record model and OS coverage separately.
- Repeat the key flows with TalkBack and the largest supported font setting. Check spoken labels, logical focus and return focus, visible controls, keyboard overlap, Android Back, scroll position, the capacity dot list alternative and accessible confirmation of destructive actions. Follow [Android accessibility testing](https://developer.android.com/guide/topics/ui/accessibility/testing).
- Record cold start to usable Today, search responsiveness and save latency under the 500-note fixture. Compare like-for-like builds on the same device. A measured delay that makes a task unusable blocks the candidate. The [usability targets](../design/USABILITY_TEST_PLAN.md) are hypotheses, not an automatic release score.
- Use Pending, Pass, Fail or Blocked. A blocked or flaky safety check cannot pass by rerunning until green. Preserve the first failure, diagnose it, fix it and repeat both the failing scenario and its neighboring cases. Link each result to the tested revision and environment. Follow the [release decision](DEFINITION_OF_DONE.md).

## Q244 to Q253

Use the [capacity cases](../product/ACCEPTANCE_CRITERIA.md) as regression fixtures. Migrate a legacy Overwhelmed entry, an empty backup and a day with several moments. Verify old timestamps and answers, no inferred pause, no duplicate event on retry, a stable day across travel, private transition delivery after reboot, independent writing after removal and cleanup of all jobs on Delete all. Verify system behavior on physical Android before release.

## Q254 to Q262

No schema change. Restore a previous backup with one moment, identical timestamps, a skipped date and a capacity-only date. Verify stable day membership and IDs before and after rendering. Keep contact pause and lock active across history navigation. Check keyboard access, TalkBack, increased font scale and scrolling on Android.

The web prototype review covered a single dot at compact and regular sizes, adding a second and undoing, a four-point past journal, correction from the list, a crowded seven-entry day, a prose-only date, skipped dates and return navigation. Android checks remain outstanding.

## M0.3 · Transaction isolation

Use synthetic parent and child rows in a native Android build. Repeat on a cold reopen.

| Exercise | Required observation |
|---|---|
| Insert a child with an absent parent inside the same transaction path used by commands. | Foreign key enforcement rejects it. No partial change remains. |
| Pause a test transaction after an uncommitted edit. Submit an unrelated read and write through the public storage boundary, then force the edit to roll back. | The read waits and sees the original value. The independent write commits once outside the failed transaction. The queue accepts the next operation. |
| Interrupt a migration after a data change and before the version bump. Reopen and retry. | Original rows and prior version survive together. A successful retry advances the version once. |
| Deny key access or supply an unreadable existing fixture. | Initialization stops before migration. No replacement database, schema or key is created. |

Record device and library versions, constraint result, operation order and final fixture counts. Keep keys and row contents out of evidence.

## Example evidence record

For a visual review, record the tested revision, `npm run verify:ui` result, viewport and text sizes, entry and Back paths, expected and observed screens, focus and scroll behavior, labels and observable target sizes, and the local screenshot directory. Note failures, blocked checks and remaining Android coverage. Keep screenshots synthetic and out of Git.

| Field | Planning example |
|---|---|
| Case | M0.2 · Synthetic journal round trip |
| Build and device | Pending. Record exact SDK, commit, build type, OS and device model. |
| Setup | One fabricated journal entry. Development server stopped. Airplane mode enabled. |
| Expected | Cipher available before writing. Reopening after process death returns the same record. A missing cipher fails closed. |
| Observed | Not run. No native app exists at planning time. |
| Evidence | Pending. Record redacted pass or failure details and remaining coverage. |
