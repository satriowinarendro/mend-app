# State ownership

| Data | Owner | Refresh |
|---|---|---|
| Saved personal records | SQLite repositories | After committed commands and restore |
| Daily plan and evidence | Pure selectors | Relevant revision, local day, window or foreground |
| Selected tab and route | Expo Router | Validate destinations behind the access gate |
| Open sheet and temporary filters | Closest owning screen or shared parent | Retain position on normal back navigation. Reset on store replacement. |
| Draft input and errors | Component form | Clear after save or confirmed discard |
| Scheduled alert IDs | Reminder adapter and job table | Reconcile after OS changes |

Avoid a second persistent copy of user records in a UI store. Serialize conflicting edits to a record, reject stale revisions and show a reload option. Disable duplicate submit while saving, and deduplicate on command ID. A failed database write leaves the draft available. A failed alert after a successful write must say the item was saved and its reminder needs attention.

## Refresh and isolation

Follow [React’s guidance on derived state](https://react.dev/learn/choosing-the-state-structure). A query result is a disposable view. Keep the current session identity and change notifications in the runtime. Use a screen-local reducer for a complex draft. Begin without a global client store.

1. On focus, read the relevant records by ID, day or period. While visible, refresh on committed changes affecting those keys. Recheck the local day and zone on foreground. Do not move an open editor to a new day.
2. Send only changed keys after commit. For a corrected answer, refresh the journal, Notes index and relevant review period. A capacity edit refreshes the dated chart, list, Notes index and Today’s latest value only. A rolled-back write publishes nothing.
3. Tag reads with a session and request sequence. Ignore a late response after another request, a day change in the view, lock or restore. Never replace a dirty draft from a background read. On revision conflict keep the draft and offer a reload with discard confirmation.
4. Mask content on background. On lock, hide all private views and invalidate pending reads. Keep unsaved input isolated to the same unlocked session where possible. Before replacing or deleting the store, stop work, resolve unsaved edits and drain pending writes. Clear drafts, old view data and pending destinations when the store changes. Start a fresh session before allowing new work.

Test a delayed read returning after a restore, a journal left open at midnight and two editors saving the same revision. A stale callback must never repopulate an unlocked view with previous-store content.
