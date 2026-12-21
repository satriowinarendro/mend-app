# Test strategy

- Pure TypeScript and jest-expo. Inject clock, time zone, day type and records. Test every capacity against pause, permission and a due item. Assert unchanged deadlines, deterministic output, no implied misses and stable tie-breaking.
- React Native Testing Library. Exercise practice swaps, skip paths, font scaling, semantic labels, edit cancellation, blocked permissions and repeated taps.
- Native integration. Test SQLCipher migrations and failed key access, interrupted restore, storage exhaustion, old backup, revoked permission and notification reconciliation after an edit.
- Maestro and physical Android. Run pages 2, 3, 5 and 7 with fictitious data, then check TalkBack, lock-screen copy, recents, reboot, timezone travel, battery restrictions and a cold start in airplane mode.
- Release audit. Inspect merged manifest and packaged assets. Check network behavior and backup exclusions. Confirm no identifiers or private text in logs. Keep a record of device, OS, build, result and gaps.

## Q244 to Q253

Use the [capacity cases](../product/ACCEPTANCE_CRITERIA.md) as regression fixtures. Migrate a legacy Overwhelmed entry, an empty backup and a day with several moments. Verify old timestamps and answers, no inferred pause, no duplicate event on retry, a stable day across travel, private transition delivery after reboot, independent writing after removal and cleanup of all jobs on Delete all. Verify system behavior on physical Android before release.

## Q254 to Q262

No schema change. Restore a previous backup with one moment, identical timestamps, a skipped date and a capacity-only date. Verify stable day membership and IDs before and after rendering. Keep contact pause and lock active across history navigation. Check keyboard access, TalkBack, increased font scale and scrolling on Android.

The web prototype review covered a single dot at compact and regular sizes, adding a second and undoing, a four-point past journal, correction from the list, a crowded seven-entry day, a prose-only date, skipped dates and return navigation. Android checks remain outstanding.
