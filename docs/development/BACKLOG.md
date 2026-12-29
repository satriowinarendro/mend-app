# Engineering backlog

Planning only. No implementation has started. [Milestones and dependencies](IMPLEMENTATION_PLAN.md) describe the intended order. Stage numbers indicate delivery groups, while the original E identifiers preserve traceability. P0 covers the private pilot requirements. P1 uses volunteer feedback to refine a working build.

D1 and D2 produced the hybrid design and [interactive prototype](../design/Mend-Prototype.html). [Remaining usability questions](VALIDATION.md) travel with the relevant work below.

See [engineering readiness](IMPLEMENTATION_PLAN.md#engineering-readiness-review). E1a begins only after implementation is requested. The [coverage map](TESTING_STRATEGY.md#engineering-coverage-map) assigns technical checks to their first milestone. A dependency on a later feature moves its final integrated check to that milestone.

## First planned work · E1 / M0

| Order | Scope | Depends on | Evidence |
|---|---|---|---|
| E1a | Confirm compatible Expo, Android, React Native and storage versions. Establish local development and bundled verification builds using the [build workflow](WORKFLOW.md). | Existing handoff | M0.1 with exact versions and clean-build result |
| E1b | Prove storage initialization, protected key access and process restart on Android. | E1a | M0.2 with one synthetic record and a missing-cipher negative test |
| E1c | Verify migration rollback, unavailable keys and safe retry. | E1b | M0.3 with original record preserved |
| E1d | Check release permissions, offline launch, transfer exclusions, logs and preview masking. | E1a, E1b | M0.4 with merged configuration and observed behavior |
| E1e | Verify plain JSON transfer and recovery on a clean installation. | E1b | M0.5 with a decision record, including any remaining blocker |

E1a through E1d precede M1. Introduce the shared checks and disposable build in E1a. Exercise [C01–C05](WORKFLOW.md#commissioning-checks) and record local verification evidence. E8 includes C06 on the locally signed candidate. E1e informs E7. Use synthetic records through the E8 release audit. The first milestone excludes production screens, full catalog workflows, scheduled delivery, account setup and publication.

## Product work · P0

| ID and stage | Deliverable | Depends on | Acceptance and demonstration |
|---|---|---|---|
| E2a · M1 | App shell, access gate, three tabs, Add and Help entry points, local light theme | E1a–d | F01, F08, F12. Skip onboarding, open all tabs, return to the right origin and avoid requesting permission at launch. |
| E2b · M1 | Discovery, catalog, My practices, personalized cue and history-preserving swaps | E2a | F02, F04. Start from a situation, fill all slots, cancel a swap and confirm another. No automatic plan or notification. |
| E4a · M1 | Day windows, eligibility and separate contact and full pauses | E2a | F04, F05b. A contact pause hides contact cues. Help stays reachable. No automatic return. |
| E3a · M2 | Plan and routine editor, occurrence identity and outcomes | E2b, E4a | F03, F07. A recurring promise has one occurrence and one outcome. Change one instance without rewriting history. |
| E5a · M2 | Today grouping, stable ordering and earlier open items | E3a | F04, F07. Handle ties, Anytime, Later and an unresolved promise through midnight. |
| E6a · M3 | Dated journal, draft recovery, quick answers, writing menus and history navigation | E2b, E4a | F09, Q211–217, Q219–220, Q228–234. Two entry routes share one date. A failed save retains the draft. Only explicit answers count. |
| E4b · M3 | One-tap capacity, timed events, daily dots, correction and Undo | E6a | F05, Q244–262. Preserve adjacent minutes, repeated levels, optional writing and blank dates. Never rewrite the practice cue. |
| E5b · M4 | Ordinary notes, search, pins, archive, explicit conversions, Add and journal context actions | E5a, E6a | F06, F08, Q151–156. Search 500 notes, cancel a conversion and preserve the source and list position. |
| E3b.1 · M4 | Historical single-slot inexact feasibility probe. See [probe](REMINDER_PROBE.md). | E1d, E4a | Historical host evidence only. Quiet-hour suppression is superseded by the v0.1 decision. |
| E3b · first slice | [Prove one explicitly timed plan reminder in installed Mend](NOTIFICATION_TESTS.md#first-feasibility-check). | E3a, E4a, E3b.1 | Eligible delivery, denial, revocation, pause, expiry and cancellation. Audit the release manifest. |
| E3b · M4 | Broader local plan and transition reminders with permissions, grouping and reconciliation | E5a, E4a, E4b, E3b.1 | F05b, F11. [N01–N14](NOTIFICATION_TESTS.md), with import and deletion checks completed in E7. Denial leaves manual flows available. Snoozing one grouped item preserves the others. Recheck a stale tap after unlock. |
| E6b · M5 | My week, historical answers, corrections, linked outcomes and optional impressions | E5a, E6a, E4b | F10, Q235. Trace four recorded dates to their sources. Correct one and check that the day count stays at four. |
| E7 · M6 | Lock lifecycle, plain JSON export with privacy warning, restore, cancellation and Delete all | E1e, E3b, E5b, E6b | F12, F12b. Recover on another device. Cancel or interrupt recovery. Verify stale alerts after reset and independent backup survival. |
| E8 · M6 | Release audit, accessibility, content and safety review | E7 | Applicable v0.1 [acceptance cases](../product/ACCEPTANCE_CRITERIA.md), [six signed-candidate journeys](TESTING_STRATEGY.md#six-candidate-journeys) and [release checks](DEFINITION_OF_DONE.md). Resolve exposure, data loss and unsafe contact behavior before pilot. |

**E3b evidence.** Recurring plan and private transition expansion, scoped snooze, and protected group resolution have host coverage. The [notification test matrix](NOTIFICATION_TESTS.md) still requires installed Android evidence for delivery, access, pause, tap and lifecycle behavior. Restore and Delete all checks remain with E7.

**E6b scope.** My week reads original journal answers and explicitly linked persisted plan occurrences. Dated history and voluntary impressions remain independent of source corrections. Plan links require an explicit selection. The timing suggestion workflow (F10b) is deferred until after personal daily use and feedback. A person can still edit a plan manually. Restore and deletion checks remain with E7.

## Deferred candidate · after personal use

F10b is not a v0.1 deliverable or release gate. Revisit the timing suggestion workflow after daily use feedback. If it is pursued, test preview, cancellation, explicit acceptance and preservation of existing alert times on cancellation.

## Pilot · M7

**E9 · P1.** After E8, run the voluntary four-week pilot with [usability tasks](../design/USABILITY_TEST_PLAN.md). Evaluate recall, retrieval and perceived pressure. Revisit wording or timing using consented observations only. Keep personal records off GitHub.

For each completed item, record the acceptance IDs, fixture, build and device when relevant, expected and observed results, regressions and remaining gaps. See [testing strategy](TESTING_STRATEGY.md).
