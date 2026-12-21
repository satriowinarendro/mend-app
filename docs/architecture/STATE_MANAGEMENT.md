# State management and local data access

**Decision for v0.1.** Start with React state, Expo Router, a small runtime for access and invalidation, and the [SQLite repositories](DATABASE.md). Defer Zustand, TanStack Query and persistent UI caches. Every feature must work with the network disabled. Follow the [project boundaries](PROJECT_STRUCTURE.md).

## One owner per value

| Value | Owner | Lifetime |
|---|---|---|
| Notes, practices, answers, capacity, plans, schedules and preferences | Encrypted SQLite | Until changed, removed or replaced |
| Today, Notes results, journal chart and My week | Queries and pure selectors over committed records | Disposable view, recomputed for a date, filter or period |
| Tab, open route, journal day and opaque target ID | Router | Current navigation stack. Never put prose, search terms or backup paths in parameters. |
| Sheet, filter, search, scroll anchor and cursor | Screen or nearest common parent | Preserve on normal back. Clear on replacement. |
| Draft text, local edit sequence, validation and save status | Local form state or editor reducer | Through the edit, including recoverable failure. Explicit plan and ordinary note forms commit on Save. |
| Access gate, active store generation and change subscriptions | One runtime supplied through a stable context value | Reset on replacement or deletion. Never put record arrays in this context. |
| OS identifiers and delivery health | Reminder adapter and encrypted job records | Reconcile independently of the saved action. |

[React state guidance](https://react.dev/learn/choosing-the-state-structure) and the [required engineering guidance](../development/REQUIRED_SKILLS.md) inform this split. Derive values in render or selectors. Dispatch changes from the previous state when events can overlap. Treat a new default as a fallback only until someone edits the field. Preserve deliberate empty strings and false values.

| Alternative | Reason to defer | Revisit when |
|---|---|---|
| Zustand | Navigation and nearby state already cover temporary UI. A second record store would require synchronization and clearing on lock. | Two independent mounted flows need the same transient workflow and no route or shared parent owns it naturally. Use only transient slices. |
| TanStack Query | The current workload has one local writer and no server state. Start with explicit refresh on focus and committed changes. | Repeated query lifecycle, deduplication or pagination logic becomes hard to keep correct across screens. Require offline reads, no persistent cache and store-generation isolation. |
| Broad Context for records | A journal keystroke should not invalidate the entire app. | Keep Context for stable dependencies. Measure renders before introducing more machinery. |

## Read and write contract

1. A screen requests a typed view by day, ID, search filter or range. A single queued read gathers a consistent snapshot. Run pure transformations outside the queue. Never let a screen hold the database handle. Distinguish loading, ready, empty, unavailable, locked and error states.
2. Subscribe while focused, then read. Use [Expo Router focus cleanup](https://docs.expo.dev/versions/v58.0.0/sdk/router/) to invalidate the request on blur. Tag each read with store generation, access session, query identity and request number. A newer request or a change during a read invalidates its result. Re-read on focus even if the screen missed a signal.
3. A command carries a stable intent ID, target, expected revision where applicable and current store generation. Validate again at execution. A repository transaction saves all related changes and its receipt. Rollback emits nothing. Publish affected keys after commit, even when the originating screen has closed. Never broadcast personal content.
4. Group related keys from the same commit into one refresh. A small focused listener is sufficient. If shared change counters are exposed to React, use [useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore) with stable primitive snapshots. Never query SQLite from render. Reconcile OS jobs after commit. If scheduling fails show “Plan saved. Reminder needs attention.” Retry scheduling alone.

| Committed change | Refresh now if visible | Preserve |
|---|---|---|
| Journal prose, tags or pin | Dated journal, Notes and any explicitly eligible Today preview | Answer counts, plan order and cursor |
| Quick answer correction or removal | Journal, Notes and each displayed review containing the original day and practice | Other blocks, assessments, active choices and plan outcomes |
| Capacity log, correction or Undo | Journal chart, list and date neighbors, Notes and today's latest level if relevant | Reminders, practice cues, plans and weekly evidence |
| Plan moved or completed | Plan detail, old and new days, Today, linked notes and affected review ranges | Journal answers and other occurrences |
| Practice swap, pause or permission change | Relevant eligibility, active history and desired alert groups | Saved observations, original deadlines and unrelated preferences |
| Successful restore or Delete all | Invalidate all old views and routes before first read of new generation | Destination security policy on restore. No private draft after either operation. |

## Journal autosave

Save text after **400 ms idle** or **2 seconds of continuous editing**, whichever comes first. These are starting values for device testing. Use one in-flight save per editor and coalesce subsequent edits into the newest pending snapshot. Quick answers and capacity taps commit immediately as separate intents. Never debounce intentional taps. Apply block-level changes so a text save cannot replace a concurrently saved answer.

```mermaid
stateDiagram-v2
    [*] --> Clean
    Clean --> Dirty: Edit
    Dirty --> Saving: Timer or flush
    Saving --> Clean: Latest edit committed
    Saving --> Dirty: Newer edits waiting
    Saving --> Failed: Write rejected
    Failed --> Saving: Retry
    Saving --> Conflict: Stale revision
    Conflict --> Dirty: Resolve draft
    Conflict --> Clean: Confirm discard and reload
```

- Capture the displayed day, block IDs, base revision and edit sequence at save start. Typing during a save advances the edit sequence. A successful write advances the base revision only for its own snapshot. Keep newer text and selection. Show Saved only when the newest edit is durable and no write remains.
- For example, edit 7 is in flight when edit 8 arrives. If 7 succeeds, save 8 against the returned revision. If the result of 7 is uncertain, resolve its command receipt before retrying with the same ID. Never reuse 7's ID for 8. A stale success cannot clear a newer error.
- On concurrent first appends resolve one journal by the original day. Rebase disjoint block changes against the committed revision. When both edits affect the same text, retain the draft and show the saved text for review. Allow deliberate replacement against the latest revision or confirmed discard and reload. Never silently choose the last writer.
- Done, Android Back, date changes and actions leaving the editor flush pending text first. On failure retain the draft and offer Retry, Stay or explicit discard of unsaved changes. Avoid a second save on repeated Back. A midnight rollover can refresh Today without rebinding an open draft.

## Background, lock and recovery

Observe [AppState](https://reactnative.dev/docs/0.88/appstate) and mask private surfaces immediately. Attempt a pending flush independently of the mask. Do not wait for a write before hiding content. An [Android process can be terminated](https://developer.android.com/guide/components/activities/process-lifecycle) before a background callback finishes. Only committed changes are guaranteed after restart. Never persist a plaintext recovery draft.

On lock invalidate outstanding reads and unmount private screens. A short-lived draft may remain in memory inside the locked runtime only for the same editor and store. Reauthenticate before restoring it. Verify its base revision first. On foreground recheck the gate, date, zone, current permission and stale destinations before exposing any private data.

A picker can background the app. Recheck access on return. Before export resolve drafts and take a consistent snapshot. Before [replacement](STORAGE_RECOVERY.md#restore-without-merging) stop new edits, flush pending drafts, drain queued work and bind the preview to the current generation. Cancellation keeps the live store. After separately confirmed Delete all, cancel pending timers and reject queued work without saving discarded drafts. Invalidate late callbacks before releasing a new session.

## Acceptance checks

All scenarios below are planned. Use deferred responses and a fake clock for deterministic ordering. Repeat lifecycle cases on physical Android.

| ID | Exercise | Pass condition |
|---|---|---|
| S01 · F09 | Type through a delayed save and hold the keyboard open | No lost edit, cursor jump or premature Saved. Continuous typing invokes the maximum wait. |
| S02 · F08, F09 | Retry an uncertain save, double-tap Save, then intentionally tap the same level twice | One form record, two capacity IDs and no duplicate retry. |
| S03 · F09, F10 | Two routes append, then edit the same block. Correct an answer during prose autosave. | One dated note, independent changes preserved, same-block conflict visible, original review refreshed once. |
| S04 · F06 | Change search twice while a slow earlier result is pending. Leave and return after an archive. | Latest query wins. Updated list preserves the nearest valid scroll anchor. |
| S05 · F04, F11 | Save a plan while OS scheduling fails, then retry | Today and Plans agree. One occurrence, one alert request after recovery. |
| S06 · F09, F12 | Cross midnight, background while saving, lock and terminate the process | Mask immediately. Recover committed writing under its original day without promising the last uncommitted keystrokes. |
| S07 · F12, F12b | Restore or delete during a delayed read, then deliver an old picker callback | No old text, route, job or file operation can cross into the new generation. |
| S08 · F05, F10 | Log capacity from Today, return to an already mounted journal and open My week | Updated chart and latest level. No practice, reminder or evidence change. |
