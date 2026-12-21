# State ownership

| Data | Owner | Refresh |
|---|---|---|
| Saved personal records | SQLite repositories | After committed commands and restore |
| Daily plan and evidence | Pure selectors | Relevant revision, local day, window or foreground |
| Selected tab, open sheet, temporary filters | Navigation or Zustand | Discard on lock or reset as appropriate |
| Draft input and errors | Component form | Clear after save or confirmed discard |
| Scheduled alert IDs | Reminder adapter and job table | Reconcile after OS changes |

Avoid a second persistent copy of user records in a UI store. Serialize conflicting edits to a record, reject stale revisions and show a reload option. Disable duplicate submit while saving, and deduplicate on command ID. A failed database write leaves the draft available. A failed alert after a successful write must say the item was saved and its reminder needs attention.
