# Proposed local schema

All user tables are in the encrypted database. Use stable local IDs, creation/update instants and schema migrations. Store event instants alongside the original local day and zone so travel will not move recorded history.

| Table group | Essential fields and rules |
|---|---|
| preferences, routine_windows | locale, optional label, quiet hours, day type, weekday, local start/end, pause scope, optional end |
| practice_selections | Stable local practice ID, required catalog reference for new selections, optional private reason, cue, response and concise reminder. One main when active, at most two others, unlimited saved. Permit an empty selection. |
| bundled content | Internal category and discovery keys are catalog metadata. Never use a category key as a practice identity or a user rank. |
| plans | Stable ID, optional practice and origin, promise flag, cue, due time and zone, optional repeat rule, reminder choice, enabled state and revision. Capacity never selects a different cue. |
| plan_occurrences | Plan ID, stable occurrence key, scheduled time, explicit outcome and revision. Unique plan plus occurrence key. Index status and due time. |
| capacity_events | ID, level, instant, original local day and offset. Many per journal day. Index day, instant and stable ID. |
| transition_reminders | ID, private label, local wall time, repeat days, enabled and revision. Starts empty. |
| care_notes | category and private text. A derived item stores its own copy and optional source ID |
| moments, reflections | kind, tags, optional private text, nullable origin. Index local day and type |
| reminder_jobs | target kind and ID, revision, desired instant, OS ID, state. Unique active logical reminder |
| applied_commands | idempotency key, completed instant, result reference. Bound retention |

Use transactions for practice swaps, linked writes and status plus reminder invalidation. Enforce foreign keys and enum constraints. Detach optional source references when the source is removed. Recompute summaries from original observations. Never export device secrets, OS notification IDs or transient state. Test upgrade from every supported backup version.

## M0 connection contract

Prove this proposal on a disposable device fixture before creating feature tables. See [Expo SQLite transactions](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/#executing-queries-within-an-async-transaction) and [SQLCipher detection](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/#sqlcipher).

1. Distinguish first use from an existing store or interrupted replacement. Never silently initialize over unreadable data. Open one live connection behind the storage boundary. Check `PRAGMA cipher_version` before writing anything. Apply the protected key before reading the schema. Verify access to the existing database or stop for recovery.
2. Enable and read back `PRAGMA foreign_keys` before any transaction on each open. Run numbered migrations with their version advance in the same transaction. Check references before commit. Refuse unsupported newer schemas without modifying the data.
3. Serialize **all** live reads and writes through one queue, including foreground refreshes. Use `withTransactionAsync` on that verified connection for grouped changes. Pass a transaction-scoped executor to participating operations. Never enqueue recursively or await user input, device effects or unrelated work inside a transaction.
4. At this SDK, `withExclusiveTransactionAsync` opens another connection. The original foreign key setting does not carry over and cannot be enabled inside that transaction. Ordinary asynchronous transactions can accidentally include unrelated queries on the same handle. The queue guards against that second risk. Verify both isolation and constraint enforcement in M0.3.
5. Keep reads bounded to avoid delaying saves. Measure latency under the 500-note fixture before considering parallel readers. Each additional connection, including a staging store, would need independent cipher, key and integrity checks. Quiesce the live queue before closing or replacing the store.

## Approved UI mapping

The app presents unified lists and editors. The internal table groups describe storage responsibilities only. Expose one plan identity with optional repeat, promise, source and reminder properties. A routine that is also promised has one occurrence and one outcome per scheduled instance. Never duplicate it as a second promise. Expose a unified Notes query across preference, moment, feeling and free-text sources. Preserve source identity and avoid duplicating a single note in weekly counts.

## Daily journal identity

Proposed model for the single local profile. Journal notes carry a stable ID, kind, local calendar date, editable content and revision. Enforce a unique local day for journal notes only. Ordinary notes can share a date. Route all opens through the same repository. Create only after first content. Use a transaction and version checks to avoid duplicate creation or last-writer draft loss. Preserve the date key when the device changes time zones. Bind responses to the same note ID. Indexing and backup must honor the existing encryption and privacy constraints.

## Review data and migration checks

Associate structured answers with the original dated journal, question, answer definition and local time. A correction replaces its earlier response. Keep the originating plan occurrence ID for explicit links. Save optional weekly self-assessments independently with date, scope and selected answer. Support a review with no daily records. Keep all records in the same encrypted store and manual backup. Restore a pre-review backup with no inferred practice observations or self-assessments. Round-trip a newer fixture with revised answers and optional assessments. Verify recomputation and delete all. See [practice history](../design/PRACTICE_HISTORY.md) for the approved retention rules.

## Practice migration fixtures

Round-trip an empty setup, a single practice and three active practices with saved entries, long personal text and an existing repeating promise. Preserve original local dates, practice IDs, rank and link targets through encrypted backup and restore. For any older fixture with only an area reference, retain original records and leave ambiguous links unset. An old area cannot identify a chosen behavior. A catalogue wording change must never overwrite a private edit. Verify deletion clears sensitive local data, cancelled migration rolls back and repeated migration cannot duplicate a plan.

## Practice discovery preferences and journal answers

Store only selected discovery keys in encrypted local preferences. Clearing those keys leaves plans, practice choices and journal records intact. Carry preferences through manual encrypted backup and delete all. Older backups without these keys default to no preferences.

Keep prose, user-editable prompt text and structured answer references as independent ordered blocks in the same note. The proposed upsert key is journal ID plus practice ID. Preserve a stable block ID and original option label and question version. Correct or remove a single answer atomically. Recompute its summary without replacing the surrounding journal. For an older backup with prose only, retain the exact writing and create zero structured answers. Keep unknown versions readable from the saved wording and do not infer compatible option keys.

## Practice timeline and original dates

Keep activity intervals and role changes separate from responses. Use a stable practice ID across returns, even when an answer predates activation. Preserve original local day, option keys and assessment window. Use one unique current response per journal ID and practice ID. Add mixed without changing earlier answer keys. Correct or remove at source transactionally and invalidate any summary containing that date. Keep all unrelated blocks intact. No automatic history purge. Delete all includes selections, earlier answers, intervals, assessments and derived local data.

Migration fixtures must preserve original option wording from older backups, prose order, unselected answers, gaps, mixed outcomes and the same practice across reactivation. Test a correction after restore and interrupted migration rollback. Never infer activity periods from old journal text or alter the contents of a previously exported backup.

## Catalog update · Q228–235

Use discoveryGroups only for finding practices. For a legacy backup containing the former six preference keys, preserve the same selected values as discovery preferences without inferring any writing interests. Clear them independently. Never use a renamed field to re-enroll practices.

Snapshot each answer with practice ID, original question and option wording, option key and question version. For a correction, use its original options if supported. If unavailable, show the saved wording and let the user remove it or explicitly replace it using the current question. Do not reinterpret a previous choice by its position. The 34 revised sets advance to version 2. The eight unchanged sets remain at version 1. Preserve the shared mixed and no_occasion keys where applicable, grouped by question version. Keep old incompatible versions separate. Existing inserted writing and template text stays untouched.

## Capacity migration and deletion

Attach entries to the local journal day. Insert by a stable command ID. Repeated user taps are distinct commands even within one minute. Editing a level keeps the original instant. Preserve prose in the journal independently. Avoid cascading removal into writing or practice answers.

For imports containing a legacy capacity field, retain known events, original timestamps and labels. Keep Overwhelmed and prior stress flags as historical context. Never infer Drained, a pause or a new time from these values. Preserve older custom text privately. Default to the catalog reminder unless the user deliberately personalized the cue. Do not enable schedules during upgrade. Include events and schedule definitions in local backup, restore and Delete all. Reconcile device jobs against current permissions and pauses after restore.
