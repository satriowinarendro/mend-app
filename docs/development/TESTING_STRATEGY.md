# Test strategy

- Pure TypeScript and jest-expo. Inject clock, time zone, day type and records. Test every capacity against pause, permission and a due item. Assert unchanged deadlines, deterministic output, no implied misses and stable tie-breaking.
- React Native Testing Library. Exercise practice swaps, skip paths, font scaling, semantic labels, edit cancellation, blocked permissions and repeated taps.
- Native integration. Test SQLCipher migrations and failed key access, interrupted restore, storage exhaustion, old backup, revoked permission and notification reconciliation after an edit.
- Maestro and physical Android. Exercise onboarding, the after-work and busy-schedule scenarios, historical corrections and restore with fictitious data, then check TalkBack, lock-screen copy, recents, reboot, timezone travel, battery restrictions and a cold start in airplane mode.
- Release audit. Inspect merged manifest and packaged assets. Check network behavior and backup exclusions. Confirm no identifiers or private text in logs. Keep a record of device, OS, build, result and gaps.

## Q244 to Q253

Use the [capacity cases](../product/ACCEPTANCE_CRITERIA.md) as regression fixtures. Migrate a legacy Overwhelmed entry, an empty backup and a day with several moments. Verify old timestamps and answers, no inferred pause, no duplicate event on retry, a stable day across travel, private transition delivery after reboot, independent writing after removal and cleanup of all jobs on Delete all. Verify system behavior on physical Android before release.

## Q254 to Q262

No schema change. Restore a previous backup with one moment, identical timestamps, a skipped date and a capacity-only date. Verify stable day membership and IDs before and after rendering. Keep contact pause and lock active across history navigation. Check keyboard access, TalkBack, increased font scale and scrolling on Android.

The web prototype review covered a single dot at compact and regular sizes, adding a second and undoing, a four-point past journal, correction from the list, a crowded seven-entry day, a prose-only date, skipped dates and return navigation. Android checks remain outstanding.

The [database test matrix](DATABASE_TESTS.md) expands the native and product checks with expected results for M0 through M6. All database execution is pending.

Include [S01–S08](../architecture/STATE_MANAGEMENT.md#acceptance-checks) for stale reads, overlapping autosaves, navigation and session changes. Record separate evidence for simulated timing and physical device runs.

For [N01–N14](NOTIFICATION_TESTS.md), measure scheduling, actual delivery and tap handling separately. Include a quiet-hours test with React stopped and a force-stop repair test.

Use [C01–C05](WORKFLOW.md#commissioning-checks) to test the CI workflow itself, including failures and skipped jobs. Run C06 separately with a local candidate. Record the exact revision tested, the build type and any omitted device coverage.

## Engineering checkpoints

Use the [current flow diagrams](../diagrams/End-to-end.md) and [acceptance criteria](../product/ACCEPTANCE_CRITERIA.md) as the test oracle. Record synthetic fixture IDs and sanitized observations. Never include keys or personal text in evidence.

| When | Minimum coverage | Failure to investigate |
|---|---|---|
| M0 native feasibility | Clean Android build, cipher capability check, encrypted restart, key unavailable, failed migration, airplane mode and release manifest | Plaintext fallback, missing or silently reset store, unexpected permission or network dependency |
| Each domain change | Fixed local clock, window boundaries, time zone changes, tied due times, both pause scopes, denied permission and all capacity levels | Any inferred miss, shifted deadline, duplicate date or altered practice cue |
| Each screen change | Component interactions, large text, TalkBack names, keyboard and Android back behavior, empty and retry states | Hidden action, leaked preview, mistargeted navigation or lost draft |
| Integration | Two routes to one journal date, distinct same-minute logs, 500-note search, concurrent edits, repeated reminder retries, history corrections | Duplicate plan, stale list row, leaked content or inconsistent review total |
| Release candidate | Signed artifact with embedded bundle on physical Android, clean install and upgrade, process death, restore onto another device, interrupted deletion, reboot and revoked permissions | Any exposure, silent loss, unsafe prompt or unresolved recovery failure |

### M0.3 · Transaction isolation

Use synthetic parent and child rows in a native Android build. Repeat on a cold reopen.

| Exercise | Required observation |
|---|---|
| Insert a child with an absent parent inside the same transaction path used by commands. | Foreign key enforcement rejects it. No partial change remains. |
| Pause a test transaction after an uncommitted edit. Submit an unrelated read and write through the public storage boundary, then force the edit to roll back. | The read waits and sees the original value. The independent write commits once outside the failed transaction. The queue accepts the next operation. |
| Interrupt a migration after a data change and before the version bump. Reopen and retry. | Original rows and prior version survive together. A successful retry advances the version once. |
| Deny key access or supply an unreadable existing fixture. | Initialization stops before migration. No replacement database, schema or key is created. |

Record device and library versions, constraint result, operation order and final fixture counts. Keep keys and row contents out of evidence.

### Example evidence record

| Field | Planning example |
|---|---|
| Case | M0.2 · Synthetic journal round trip |
| Build and device | Pending. Record exact SDK, commit, build type, OS and device model. |
| Setup | One fabricated journal entry. Development server stopped. Airplane mode enabled. |
| Expected | Cipher available before writing. Reopening after process death returns the same record. A missing cipher fails closed. |
| Observed | Not run. No native app exists at planning time. |
| Evidence | Pending. Record redacted pass or failure details and remaining coverage. |
