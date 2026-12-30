# Mend Android data model

Engineering decision for v0.1, 21 December 2026. This is the target schema for the [Android plan](../development/IMPLEMENTATION_PLAN.md). The app has no deployed database. Table names describe responsibilities and constraints for implementation. Introduce them only as each milestone needs them.

**Use one encrypted SQLite database per installation.** Use `expo-sqlite` directly, strict TypeScript repositories, bound values and reviewed numbered migrations. Keep one owner for all live queries. [Drizzle supports Expo and bundled migrations](https://orm.drizzle.team/docs/sqlite/connect-expo-sqlite). Defer it because our first risks are key handling, isolation, cross-row invariants and safe recovery. We accept manual mapping and migration review. Reconsider if schema drift or repetitive mapping causes defects. Require the same [storage tests](../development/DATABASE_TESTS.md) for any adapter.

Read alongside [recovery](STORAGE_RECOVERY.md), [state ownership](STATE_MANAGEMENT.md) and the [product contract](../product/BASELINE.md). The [engineering guidance](../development/REQUIRED_SKILLS.md) informs the native build and derived views. A local query can be pending, unavailable or empty. Only a successful empty read means no records. No network cache, parallel store or analytics.

## Conventions and ownership

- Use opaque random text IDs generated once per intent. Bundled practices use permanent catalog IDs. Identifiable mutable records have creation and update instants plus an integer revision. Children edited together can use their parent's revision. Reject stale edits. Composite keys below replace a separate row ID where appropriate.
- Use integer UTC milliseconds for instants, ISO calendar dates for days, minutes since midnight for wall times, IANA zone IDs and signed offset minutes for captured events. Keep event time distinct from a later edit time. A dated journal owns its original day even when editing abroad. A scheduled time may exist without a delivery time.
- Require values by default, with absent optional values represented by null. Use checked enums, boolean checks, valid ranges, foreign keys and unique indexes. Validate real calendar dates, zone meanings, payload bounds and cross-row rules in the command and import validator. Use explicit ordering with an ID tie-breaker.
- Bundle [practices](../content/PRACTICES.json), [prompts](../content/REFLECTION_PROMPTS.json) and [templates](../content/JOURNAL_TEMPLATES.json). Validate new references against the bundle. Historical practice IDs survive a missing catalog entry. Keep practice display labels with archived references when available. No foreign key from observations to active selections. Keep the saved wording readable. Block creation of custom practices.
- Default to restricting parent removal. Cascade only owned children on deliberate permanent removal. Unlink associations without deleting the other record. Archiving is reversible and never cascades. Index child keys used for reverse lookups. See SQLite [foreign keys](https://www.sqlite.org/foreignkeys.html) and [partial uniqueness](https://www.sqlite.org/partialindex.html).

## Preferences and practices

| Table | Fields and enforced identity | Write rules |
|---|---|---|
| `preferences` | Single fixed row. Setup status, locale, optional private label, general prompt limit, category opt-ins | No account. Keep current OS permission and device lock enrollment outside portable settings. |
| `routine_windows` | Day type, weekday, named window, local start and end. Unique per combination of day type, weekday and name | Validate overlaps and midnight wrap. Editing windows cannot move explicit deadlines. |
| `day_choices` | Original local day as key. Optional day override, current suggestion choice and skip or rest state for that day | Refresh remaining general suggestions only. No evidence or implied outcome. |
| `pauses` | Scope as key, start and optional end instant | Independent contact and full pauses. Full wins while active. Ending one leaves the other intact. An open-ended pause persists until deliberately lifted. |
| `discovery_preferences` | One row per selected discovery key | Clearing these leaves practice selections and writing untouched. |
| `practice_selections` | One row per chosen or saved practice ID. Optional private reason, behavior, cue, response and reminder override, saved order | A selection with no current period is saved. No row is needed to answer a question. Resolve defaults from bundled content. |
| `practice_periods` | Selection ID, slot, original start day and instant, optional exclusive end instant and local closing day, captured zones | Three slots only. Unique open period per slot and per practice. Keep ended periods across returns. |
| `daily_offers` | Original day as primary key, optional suggestion ID and version, reserved instant | Reserve before presenting any unsolicited question. Never reserve for a manual request, suppressed offer or mere open. A crash can skip an offer but cannot double it. No prose or manual topic history. |

For a confirmed swap, close displaced periods first, open new ones and check the final set in one transaction. If any slot is active there must be one main. Validate no overlapping periods per slot or practice. A same-day swap can touch two practices. Count an active date once per practice, respect the exclusive end at midnight and omit inactive gaps. An explicit answer remains visible even outside those dates. Never generate missing periods from answers. See [history](../design/PRACTICE_HISTORY.md).

## Notes, daily journal and review

```mermaid
erDiagram
    NOTES ||--o{ NOTE_BLOCKS : contains
    NOTES ||--o{ CAPACITY_EVENTS : records
    NOTES ||--o{ NOTE_TAGS : carries
    NOTES ||--o{ NOTE_PLAN_LINKS : links
    PLANS ||--o{ NOTE_PLAN_LINKS : references
```

| Table | Fields and enforced identity | Write rules |
|---|---|---|
| `notes` | ID, kind (ordinary or journal), original local day and zone, optional category and title, optional pinned and archived instants, show-on-Today flag | Unique day only for journals, including archived journals. Unlimited ordinary notes per day. Show-on-Today requires an active pin. Unpin or archive clears that opt-in. |
| `note_blocks` | ID, note ID, position, kind and saved instant. Unique position within note. For text, store body, optional editable timestamp and optional prompt or template provenance | Use separate ordered text blocks for an inserted question and its reply. Preserve writing on removal. Timestamp removal leaves event times intact. Ordinary details, preferences, feelings and moments use the same notes and blocks. |
| `note_blocks` answer variant | Require practice ID, question version, original question, selected option key, original label and response instant. Unique (note ID, practice ID) for answer blocks only | Journal parent required. No body on answers or answer fields on text. Corrections preserve block ID and position. Distinguish mixed, no occasion, uncertain and absent. Never decode by option order. |
| `note_tags` | Note ID and tag key as composite primary key. Preserve display label | Index tag then note. Search only on explicit request. |
| `capacity_events` | ID, journal note ID, checked level, recorded instant, original zone and offset. Index note, instant, ID | Journal parent required. Record only for today. Multiple identical taps are valid. Edit only the level, undo by ID. Associated writing is an independent block. |
| `note_plan_links` | Note ID and plan ID as composite primary key. Index reverse direction | Link existing or commit with new plan. Never copy prose automatically. Unlinking cannot change a schedule. |
| `legacy_context` | Original record ID, source format, supported legacy kind and original label or text, optional original day and instant | Use only for recognized historical fields without a safe current mapping, including prior stress flags. Preserve for reading and export. Never feed rules, chart points or reports. Reject arbitrary payloads. |
| `assessments` | Exact inclusive seven-day range, non-null scope key (overall or practice ID), question snapshot, selected key and label, saved instant, optional reference range | Unique range and scope. No required journal, activity or plan. A source correction cannot rewrite an impression. |

**First save.** Bind every entry route to a calendar date. Within one transaction, resolve or create the parent and write the first meaningful child. Confirm restoration of an archived date before any new write there. Serialize concurrent first appends, merge independent additions and retain conflicting drafts for explicit resolution. Retry with the original IDs. Flush autosave before navigating. Display Saved only after commit. Guard undo against newer revisions.

**History and search.** Show dates containing nonblank saved text, an answer or a capacity event. Exclude a now-empty shell after Undo. Keep independently linked metadata intact. Arrows skip blanks. Ordinary Notes browsing hides archives. A historical source can still lead to a protected archived entry. Index notes by archive state, original day and ID, plus pinned order. Page by the last sort key. Search bound literal text and tags inside the encrypted store, deduplicate by note before paging, omit displayed pins from the rest and return bounded previews. Profile 500 notes before adding full-text indexing.

**V6 notes storage.** The additive migration creates `note_tags`, `note_plan_links` and note command receipts. It adds derived lowercase search keys to notes and writing blocks, backfilled in bounded batches in the migration transaction. The keys support Unicode case-insensitive literal matching without SQLite's ASCII-only default case folding. Answers and capacity events have no search key and never supply a preview. Journal identity, original dates and existing blocks remain unchanged. Ordinary notes use the same parent and text blocks. Pinning and the separate Today opt-in apply to ordinary notes. Archiving clears both. A linked plan uses the plan identity, and an ongoing series can be linked between occurrences without generating another occurrence. Closing or unlinking a note never changes the plan schedule.

**My week.** Read seven dates by calendar arithmetic. Group surviving answer blocks by practice, question version and option key. Index practice, version and note for historical lookup. Read explicitly linked occurrences separately by their scheduled local day. Keep unknown dates unknown. No saved totals, grades or cross-source sums. Capacity is visible on Today and in the journal, never a practice or scheduling input.

**V10 review storage.** The migration adds nullable practice IDs to plan versions and occurrence overrides. Existing plans remain unlinked. An override is a full snapshot, so an explicit null overrides a version's link. Practice IDs can refer to a catalog practice without an active selection.

`assessments` stores one voluntary impression per practice and exact inclusive seven-day range. It retains the question, selected label, mode and any reference range as originally saved. A correction to a journal answer cannot rewrite that context. `assessment_revisions` retains only the latest revision for each scope and range after removal to reject stale edits. `applied_assessment_commands` records hashed command fingerprints for safe retries. These writes and the impression change share one transaction.

Weekly and history reads use original answer blocks and persisted linked occurrences without generating or catching up plans. Unmaterialized routine projections do not supply historical outcomes. An unresolved linked occurrence remains open. History uses local calendar weeks and exact saved impression windows, omits inactive gaps, and includes explicit answers outside active periods. No capacity event, prose, note-plan link or assessment contributes to a practice answer count.

## Plans, occurrences and reminders

```mermaid
erDiagram
    PLANS ||--|{ PLAN_VERSIONS : defines
    PLAN_VERSIONS ||--o{ PLAN_OCCURRENCES : supplies
    PLAN_OCCURRENCES o|--o{ ALERT_INTENTS : requests
    REMINDER_SCHEDULES o|--o{ ALERT_INTENTS : requests
    ALERT_GROUPS o|--o{ ALERT_INTENTS : groups
```

Each intent has exactly one source. A group is optional until an alert is eligible. The two diagrams share the same Plans table.

| Table | Fields and enforced identity | Write rules |
|---|---|---|
| `plans` | ID, stable creation order, optional originating occurrence for a follow-up, optional stop boundary and optional last generated promise slot | One identity through edits. Remove optional provenance if its target disappears. No separate promise record. |
| `plan_versions` | ID, plan ID, effective start and optional exclusive end in series order. Title, action, optional practice ID, promise flag, contact scope, cue type, optional situation or event key, scheduling mode, optional date, wall time, zone policy, repeat rule, day type and reminder choice | One initial version even for Later. Check non-overlap. Preserve prior definitions on a future edit. A reminder edit never changes the deadline. A relative offset follows the deadline. A legacy reminder keeps its saved clock time on the plan date. |
| `plan_occurrences` | ID, plan and version IDs with matching composite foreign key, immutable source slot, original and effective due fields, optional instance override, explicit linked practice if any, optional outcome and recorded time, optional snooze and suppression | Unique plan plus original slot. Reference the definition that supplied this occurrence. Keep separate rows for simultaneous plans. Index open items by due day and time, and linked practice by day. |
| `reminder_schedules` | ID, kind (general, journal or transition), enabled, private label, wall time or window, weekdays and contact scope | Transitions start empty and private. Keep desired settings when OS permission is denied. Saved reminder preferences stay dormant until explicitly activated. Track a device-local review flag for each imported schedule and plan reminder. Never accept the flag from a file. |
| `alert_intents` | ID, exactly one occurrence or schedule reference, source revision, trigger slot, desired instant, eligibility, optional snooze override for non-plan alerts and optional group ID | Separate unique indexes per source type and trigger slot. Use a plan occurrence's own snooze for its intent. Prevent duplicate logical alerts. |
| `alert_groups` | Opaque ID, effective delivery instant, membership revision, desired state, claim status, validity limit and reconciliation state | Unique live group per delivery instant. Invalidate an old revision even if membership alone changes. Retain cancellations until reconciled. Several groups can share one native wake-up mechanism. Import device claims by token and revision before republishing. |
| `applied_commands` | Command ID, kind, result reference, commit instant and store generation | Commit with the change. Same retry returns prior result. An intentional second tap gets a new ID. No text payloads. |

**Occurrence identity.** Use a single slot for a one-time plan, a source calendar date and sequence for a repeating slot, or a deliberately recorded event ID for an event cue. A situational cue that never happens creates no failure. Include creation order and ID in tie-breaking. Represent Later without a day and Anytime with a day but no clock time. Validate this distinction on restore.

The current plan store keeps a relative offset in elapsed minutes separately from the legacy reminder clock time. Only one can be set. A relative alert may fall on an earlier local date than the deadline. Resolve the deadline first, then subtract the offset. Each activated occurrence has one alert.

### Current reminder storage

Schema version 9 adds explicit activation flags to plan versions and occurrence overrides. The migration defaults these flags to off and preserves existing one-time intent rows. It does not activate old repeating preferences. `plan_reminder_intents` stores the original trigger, expiry and zone, plus an optional snoozed instant. A snooze changes that instant alone. `applied_reminder_snoozes` stores retry receipts and the expected plan revision.

`transition_reminders` stores the optional private label, local minute, weekdays, enabled state and revision. The list starts empty. `transition_reminder_intents` stores a unique source day and trigger for each prepared schedule slot. `applied_transition_commands` prevents repeated saves or deletions from applying twice. No label is sent to the native scheduler.

Recurring intent expansion uses the existing plan source-slot projection and materialization rules. It prepares the next 30 local alert dates, including dates whose relative deadlines fall later. The disposable `reminder_coverage` row records the last fully expanded date and zone. Existing overrides and outcomes remain authoritative. A changed zone suppresses prepared slots until deliberate review. Native cancellation precedes a change that could make a pending alert unsafe. Scheduling runs after the transaction on the serialized database queue. A failed registration does not undo a saved plan or transition.

The protected group resolver checks the native generation and current eligibility on the same queue as reminder edits. An explicit capacity log from a transition rechecks that generation and source before starting its journal transaction.

The current implementation uses per-slot native snapshots and alarms. The receiver claims equal-time members under one native lock and assigns an opaque group token before posting. The protected resolver checks current membership before navigation or an explicit capacity write. The broader SQLite `alert_groups` and next-wakeup design above remain a proposal. See [local reminders](NOTIFICATIONS.md) for current behavior and limitations.

**Series edits.** Generate a bounded view for the requested dates and alert horizon. Materialize before any action, override, link to an instance or notification. Persist a per-series generation cursor for scheduled promises. Catch up unresolved promised slots in bounded, restartable batches before reporting the backlog complete. Advance the cursor in the same transaction. Keep explicit historical outcomes, moves and cancellations. Never backfill a failure for an ordinary routine. A version change preserves previously addressed slots and replaces only untouched future projections. Boundaries use the original series order even if an instance later moves.

| Action | Durable result |
|---|---|
| Edit this occurrence | Keep its ID and source slot. Change effective values only. A moved occurrence is suppressed at its old time and appears once at its new time. |
| Edit this and future | Close the preceding interval, add a new definition, retain earlier slots and explicit exceptions, invalidate affected alerts and reset generation from the boundary. |
| Respond or follow up | Persist only the person's explicit outcome, such as kept, changed, missed or cancelled. Open and unknown are derived. A follow-up has a new ID. Preserve the earlier occurrence. |
| Snooze, pause or change permission | Recalculate alert eligibility and delivery groups. Keep the due time and outcome. A stale tap must pass session, revision, access and eligibility checks. |

Mend has no quiet-hours setting in v0.1. Preserve any legacy field when reading older data as needed without applying it as a delivery rule. Use a fixed instant for an explicitly timed one-off. Default recurring routines and transitions to local wall time. Keep one-time dates without an hour as calendar dates. Preserve original event dates through travel. For a nonexistent wall time, ask for a valid time when setting an explicit deadline. For a recurring general reminder, use the next valid local time only if still eligible. Show a recurring promise with an invalid time for review without silently moving its deadline. For a repeated time, generate one slot at the earlier offset. A reminder never changes a promise deadline. These are proposed scheduling defaults to test with the [plan fixtures](../development/DATABASE_TESTS.md).

**Transactions and jobs.** Save intent changes with the command. Publish changed keys only after commit. Schedule outside the transaction using opaque group ID and revision, never note text. Reconcile the published delivery snapshot and re-arm the next wake-up after interruptions, including a crash between scheduling and recording its ID. Stored requests alone cannot prove registration. Preserve other members when one is snoozed. See [reminder policy](NOTIFICATIONS.md). Expire command receipts only after the retry window closes. Reject expired requests and old generations. A retry after Undo must never recreate a removed observation.

## M0 connection contract

Prove this proposal on a disposable device fixture before creating feature tables. See [Expo SQLite transactions](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/#executing-queries-within-an-async-transaction) and [SQLCipher detection](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/#sqlcipher).

1. Distinguish first use from an existing store or interrupted replacement. Never silently initialize over unreadable data. Open one live connection behind the storage boundary. Check `PRAGMA cipher_version` before writing anything. Apply the protected key before reading the schema. Verify access to the existing database or stop for recovery.
2. Enable and read back `PRAGMA foreign_keys` before any transaction on each open. Run numbered migrations with their version advance in the same transaction. Check references before commit. Refuse unsupported newer schemas without modifying the data.
3. Serialize **all** live reads and writes through one queue, including foreground refreshes. Use `withTransactionAsync` on that verified connection for grouped changes. Pass a transaction-scoped executor to participating operations. Never enqueue recursively or await user input, device effects or unrelated work inside a transaction.
4. At this SDK, `withExclusiveTransactionAsync` opens another connection. The original foreign key setting does not carry over and cannot be enabled inside that transaction. Ordinary asynchronous transactions can accidentally include unrelated queries on the same handle. The queue guards against that second risk. Verify both isolation and constraint enforcement in M0.3.
5. Keep reads bounded to avoid delaying saves. Measure latency under the 500-note fixture before considering parallel readers. Each additional connection, including a staging store, would need independent cipher, key and integrity checks. Quiesce the live queue before closing or replacing the store.

## Migration compatibility

Round-trip an empty setup, a single practice and three active practices with saved entries, long personal text and an existing repeating promise. Preserve original local dates, practice IDs, rank and link targets through encrypted backup and restore. For any older fixture with only an area reference, retain original records and leave ambiguous links unset. An old area cannot identify a chosen behavior. A catalogue wording change must never overwrite a private edit. Verify deletion clears sensitive local data, cancelled migration rolls back and repeated migration cannot duplicate a plan.

Older backups without discovery preferences default to none. For prose-only imports preserve the writing exactly and create zero structured answers. Validate stable option keys against the saved question version. Preserve unsupported historical wording for reading and removal. Never infer active periods or achievements from text.

## Catalog update · Q228–235

Use discoveryGroups only for finding practices. For a legacy backup containing the former six preference keys, preserve the same selected values as discovery preferences without inferring any writing interests. Clear them independently. Never use a renamed field to re-enroll practices.

Snapshot each answer with practice ID, original question and option wording, option key and question version. For a correction, use its original options if supported. If unavailable, show the saved wording and let the user remove it or explicitly replace it using the current question. Do not reinterpret a previous choice by its position. The 34 revised sets advance to version 2. The eight unchanged sets remain at version 1. Preserve the shared mixed and no_occasion keys where applicable, grouped by question version. Keep old incompatible versions separate. Existing inserted writing and template text stays untouched.

## Capacity migration and deletion

Attach entries to the local journal day. Insert by a stable command ID. Repeated user taps are distinct commands even within one minute. Editing a level keeps the original instant. Preserve prose in the journal independently. Avoid cascading removal into writing or practice answers.

For imports containing a legacy capacity field, retain known events, original timestamps and labels. Keep Overwhelmed and prior stress flags as historical context. Never infer Drained, a pause or a new time from these values. Preserve older custom text privately. Default to the catalog reminder unless the user deliberately personalized the cue. Do not enable schedules during upgrade. Include events and schedule definitions in local backup, restore and Delete all. After JSON restore, require reminder review and reconcile only approved jobs against current permissions and pauses. Include plan alerts in this review.

See [upgrade and replacement protocol](STORAGE_RECOVERY.md) and [acceptance evidence required](../development/DATABASE_TESTS.md).

## V11 portable recovery

V11 adds local reminder review flags, explicit `plan_reminder_choices` and typed `legacy_context`. The migration preserves a configured one-time choice when an existing intent proves explicit activation, including pre-V9 intents without an activation flag. It does not create new delivery intents. Recurring projections remain derived, and deliberate snoozes are retained independently. Restores set review flags before the candidate is exposed. See [the portable format](STORAGE_RECOVERY.md#personal-backup-v1) for the full field allowlist and exclusions.

## V12 daily practice check-in

V12 adds an optional singleton `daily_check_in` preference and disposable `daily_check_in_intents` for the rolling local-date window. Existing databases receive no enabled schedule. The preference stores the selected minute, enabled state, revision and a device-local review flag. A random local slot ID supports the existing native group protocol. A separate prepared-through date and zone describe daily coverage. These local fields and generated intents do not transfer.

The daily schedule requires at least one active practice. Removing the last practice invalidates only daily alarms. A full pause suppresses delivery. Editing or disabling a schedule invalidates its native slots before the transaction. Native claim history prevents a second alert for the same local date after a clock-time edit. The protected resolver checks the current date and schedule without creating a journal entry.
