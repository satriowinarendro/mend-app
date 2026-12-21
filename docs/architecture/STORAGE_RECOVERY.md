# Storage, upgrades and recovery

Proposed Android contract for [F12 and F12b](../product/ACCEPTANCE_CRITERIA.md). The [schema](DATABASE.md) explains what is stored. This document defines what survives a failure. No device evidence exists yet.

## Opening a store

1. Start behind a privacy screen. Read the local recovery marker before routing any tap. Finish an interrupted deletion first. A missing or contradictory marker alongside existing files or key aliases requires recovery. After confirmed data deletion, clear the marker only when the other artifacts are gone. Never guess which store is current.
2. On confirmed first use, create a fresh store ID and random database key, protected with [SecureStore](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/). Record pending creation before provisioning. Finalize after a verified reopen. On subsequent opens, retrieve the matching key. A missing key, cancelled lock or inaccessible file must never generate a silent reset.
3. Follow the [M0 connection contract](DATABASE.md#m0-connection-contract). Check SQLCipher capability before writing. Verify schema access with the key before migrations. Keep key material and SQL arguments out of diagnostics. If access fails, offer retry or deliberate restore. Never imply that the app can recover lost keys.
4. Keep the optional screen lock independent of encryption. Re-check authentication before revealing records and after backgrounding. Device authentication policy lives locally. A restore must preserve the destination lock and cannot enroll someone else's biometrics.
5. Exclude all stores, sidecars, keys, selectors and staging files from [Android cloud backup and device transfer](https://developer.android.com/identity/data/autobackup). Inspect the signed artifact. Android SecureStore values do not survive uninstall. A verified manual export is the portable recovery path.

## Three independent versions

| Version | Owner | Upgrade behavior |
|---|---|---|
| Database schema | Ordered, bundled migrations and SQLite [user_version](https://www.sqlite.org/pragma.html#pragma_user_version) | For a supported older store, run each pending step in order under one outer write transaction for the upgrade. Advance the version with the changes. Never execute a previously applied step twice. |
| Backup format | Versioned JSON document | Validate supported format and limits, decode into logical records, transform older formats in staging and validate with the current schema. No executable SQL in an export. |
| Catalog and question | Bundled content and saved answer snapshots | Preserve label, key, question and version. A copy edit must never rewrite personal entries or plans. No database migration for a wording change alone. |

Refuse a newer unsupported schema without writing. For a failed upgrade, roll back the batch, close and verify the original version on reopen. Gate access if integrity is uncertain. Test every supported starting version, including an empty install. Run [integrity and foreign key checks](https://www.sqlite.org/pragma.html#pragma_integrity_check) separately and validate domain invariants before commit. No network migrations or destructive reset-on-error.

**Milestone sequence.** M0 proves rollback with disposable fixture versions. M1 adds settings, practice history and command receipts. M2 adds series, slots and schedule intent. M3 adds notes, blocks, daily offers and capacity. M4 adds tags, links and delivery reconciliation. M5 adds assessments. M6 verifies every supported path. Assign actual migration numbers when code ships. Historical prototype fixtures exercise compatibility rules without implying a production version exists.

## Portable backup

For the personal v0.1 build, export a single **unencrypted JSON file** on explicit request. SQLCipher still protects the live and candidate databases. Anyone who obtains the file can read or change it. Validation cannot prove origin, detect every edit or recover missing entries from an otherwise valid file. A device database copy couples recovery to a key and potentially a [write-ahead log](https://www.sqlite.org/wal.html). We accept explicit field mapping and a round-trip test for each table to keep backups portable.

| Include in a consistent snapshot | Keep on this device or regenerate |
|---|---|
| Preferences, discovery choices, routine windows, pauses, day choices and daily offer reservations | Lock enrollment, permissions, OS channel state and notification identifiers |
| Saved practices, private overrides, intervals and roles | Bundled catalog assets, derived counts, current navigation and unsaved drafts |
| Plan versions, occurrence exceptions, source slots, outcomes, deliberate snoozes, links and reminder schedule choices | Generation cursors, alert groups, generated intents, native delivery snapshot and key, retry receipts, caches and temporary files |
| Notes, ordered blocks, answer snapshots, tags, archive and pin state, capacity history, legacy context and independent assessments | Database keys, key aliases, temporary recovery secrets and local store identifiers |

### Format and file handling

- Use one UTF-8 JSON object with `format` set to `mend-backup`, integer `version` 1, UTC `exportedAt` and a `records` object with named collections matching the portable fields above. Require every v1 collection, even when empty. Use explicit allowlists per version. Preserve stable IDs, ordering and original dates. Older supported fixtures use explicit transformations only. Reject unsupported versions. The export timestamp is informational.
- Explain the risk [before opening the picker](../privacy/PRIVACY_REQUIREMENTS.md). Complete pending saves or stop with the draft intact. Ask for a new destination with a generic filename. After returning, validate the session and store generation again. Read one consistent snapshot. Do not hold a live transaction while awaiting a person or provider. Write directly to the chosen destination and confirm completion. On failure, explain that an incomplete file may remain. Never silently overwrite a prior copy.
- Prefer a device-local destination. [Android document providers](https://developer.android.com/training/data-storage/shared/documents-files) can include cloud storage. Request [local content](https://developer.android.com/reference/android/content/Intent#EXTRA_LOCAL_ONLY) where supported. This does not guarantee the file stays on-device. Never use an automatic share sheet or background export.
- Avoid extra plaintext files. Verify [Expo DocumentPicker cache behavior](https://docs.expo.dev/versions/v58.0.0/sdk/document-picker/) on Android. Prefer direct URI reads. If a temporary app-private copy is unavoidable, exclude it from automatic backup, scope it to one operation and remove it after completion, cancellation, failure or interrupted startup. Never log the file, path or content.
- Treat all input as untrusted. Bound bytes while reading even without size metadata. Apply limits to depth, record count and field lengths. Reject malformed, incomplete, duplicate-key or unknown structures, invalid dates, unsupported choices and dangling references. Import only typed data. No embedded commands, settings for lock or permission, file paths to follow or executable content.
- **M0.5** measures file size, memory, round-trip equality and cache cleanup on a lower-memory Android device using synthetic records. Publish supported limits before the pilot. A file Mend exports must be importable under those limits. Test a well-formed edited file to demonstrate that an edit can pass validation.
- **Later release**. Retain this logical schema inside an authenticated encrypted backup. Keep a clearly marked legacy JSON import so personal users can migrate. Existing plaintext copies remain readable until the owner removes them separately. Revisit before distributing to others.

## Restore without merging

Keep at most one live store and one separately encrypted candidate during replacement. Proposed Android mechanism for testing is a private [AtomicFile](https://developer.android.com/reference/android/util/AtomicFile) containing only a phase and opaque store IDs. Serialize lifecycle operations under one owner. Atomic file replacement does not lock the file or commit SecureStore, SQLite and OS jobs together. Never rename a live SQLite file away from its sidecars.

| Durable phase | Action | On interruption |
|---|---|---|
| Active A | Authenticate the local session. Resolve drafts, freeze mutations and bind preview to the current generation. Record preparation of B before allocating its fresh key. | Continue with A. For a new device A means empty setup. |
| Preparing B | Apply JSON limits and validation. Reject trailing data. Create B with a fresh device key. Stage validated records, apply destination safety pauses and set reminder review flags before activation. Derive counts from staged records and verify again after close and reopen. | Discard candidate and its key. A, its lock and schedules stay intact. Do the same on cancellation or invalid input. |
| Preview | Show counts, file date, origin warning and replacement consequences. Require explicit confirmation. Verify no intervening store change. Commit only the staged data, never reopen the file after preview. | Same as preparing. No replacement on an unanswered preview. |
| Committing B | After confirmation, block native delivery, drain work, close A and atomically point to B with A retained for recovery. Rotate session identity and recheck B behind the gate. | Use the last durable marker. If B cannot be verified, block entry and provide recovery to intact A. Never combine rows or silently show empty setup. |
| Verified B, cleanup pending | Persist this decision before removing A. Invalidate old destinations, remove old files and key, clear stale jobs, wake-ups, displayed notifications and old delivery snapshot with its key and re-read local permissions and pauses. Keep imported reminders inactive pending review. | Resume cleanup without reverting to A. Keep stale destinations invalid and retry scheduling failures. |
| Active B | Release the gate after required privacy checks. Show the restored records and any alert-delivery issue. | Normal startup. |

A restored backup must not lift a currently active safety pause on the destination. Preserve the more restrictive state for each scope until its existing expiry or an explicit change. Never enable a previously disabled schedule during migration. Discard pre-restore OS identifiers. Preserve imported schedule definitions but require an explicit decision to resume them. Then rebuild from reviewed intent, existing pauses and current permission without requesting permission automatically. Old notification taps cannot open restored records even if record IDs match. Generate fresh opaque group IDs on restore. Never replay expired deliveries.

## Delete all

Require its own confirmation. Persist a deletion marker before destructive work. Gate all reads, reject queued edits and old notification routes, clear memory, cancel scheduled and delivered alerts, remove the delivery snapshot and its key and close every handle. Remove live, pending and retired keys, database files and their sidecars, local settings and temporary exports. Verify that no private artifacts or jobs remain before clearing the marker and returning to setup. An interruption resumes deletion before any normal open. If cleanup fails, retain the marker and offer retry. Independent user-held exports survive. Never claim forensic erasure of flash storage.

Run the [storage failure matrix](../development/DATABASE_TESTS.md) at each boundary with synthetic data only.
