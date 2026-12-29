# Database acceptance and failure tests

Planned evidence for the [data model](../architecture/DATABASE.md) and [recovery protocol](../architecture/STORAGE_RECOVERY.md). All rows are **pending**. Use fictional records only. Record build, Android version, fixture, expected result, observed result and remaining gaps. Exclude keys, private text and screenshots of personal content.

## Native foundation and recovery

| Check | Exercise | Pass condition |
|---|---|---|
| D01 · M0.2 | Cold open a valid store, a build missing SQLCipher, a wrong key, a lost key and a cancelled lock. | Only the valid store reveals a record. No schema or replacement key is created on failure. A plain reader cannot access the test schema. |
| D02 · M0.3 | Run the [interleaving tests](TESTING_STRATEGY.md#m03--transaction-isolation) and a foreign key violation after reopening. | Unrelated work cannot join a rollback. The invalid reference fails on every open. |
| D03 · M0.3 | Interrupt a multi-step migration before and after the version change and before commit. Fill storage during a table rebuild. Try a newer schema. | Old or fully upgraded state only. No partial rows, no silent reset, no writes to an unsupported newer store. Retry once successfully. |
| D04 · M0.4 | Inspect a release-like build, transfer rules, app switcher, diagnostics, offline restart and leftovers after interrupted export. | No release network access, unintended transfer, private previews, residual plaintext cache files or key material in diagnostics. |
| D05 · M0.5, M6, F12 | Export twice and restore to a clean install with a distinct device key. Include empty, populated and supported prior versions. | Compare portable fields and ordered IDs, not only counts. Preserve private edits, original dates, schedule choices, hidden notes and optional history. Rebuild only device state. |
| D06 · M6, F12 | Malformed or truncated JSON, duplicate keys, missing collections, unsupported version, excessive lengths, duplicate IDs, broken links, invalid slots, insufficient space and cancel at preview. | No invalid preview or partial replacement. Original lock, data and reminders remain usable. Clean staging and key material. |
| D07 · M6, F12 | Stop before and after each marker update, key creation, database reopen and old-store cleanup. Restore an older snapshot during an active contact pause. | Exactly one verified store becomes visible. No stale callback, repeated missed alert or lifted safety pause. Repeat recovery without duplicating scheduled jobs. |
| D08 · M6, F12b | Stop after deletion confirmation and at each cleanup step. Open a previously delivered alert, then restart twice. | Finish deletion before access, cancel jobs and notifications, return to setup, preserve an independently stored backup. |

Repeat D05 with an edited but valid file and one changed after preview. Warn about origin, commit only the selected staged snapshot and leave imported reminders off until reviewed. Check cache cleanup after process death. The approved readable JSON destination is outside app storage.

## Product records

| Check | Exercise | Pass condition |
|---|---|---|
| D09 · M1, F01, F02, F04, Q200, Q205, Q215 | Skip setup, fill slots, cancel a fourth, interrupt a swap, rejoin after a gap and clear discovery. | Empty setup is valid. Swaps are atomic. One main when active, at most two additional. Gaps supply no evidence. No change to promises or saved history. |
| D10 · M2, F03, F07 | Move one recurring promise across midnight. Edit future instances. Reopen after a week away and interrupt catch-up twice. | Original slot is stable, addressed history survives, untouched future slots follow the new rule. Preserve earlier unresolved promises once. No backlog for optional routines or invented misses. |
| D11 · M2, F04, Q155 | Four simultaneous items, two promises, one separate Anytime and an undated Later item. Change day type and travel across a daylight-saving gap and overlap. | Two rows plus two more, promises first. Day view agrees. No deadline moves from a day override. One slot per intended occurrence. |
| D12 · M3, F05, F09, Q245–262 | First write via Today and Notes concurrently. Retry a capacity write, tap intentionally again in the same minute, undo one, edit a past level and erase the final child on a separate day. | One journal per original date. Both independent drafts survive. Timestamps remain stable. No empty day in arrows. No new past log. No change to planning or evidence. |
| D13 · M3, F09, Q159, Q210–214, Q231 | Request a default from two entry points, restart, manually request several more, cancel an insertion and remove a prompt beside text. | At most one unsolicited question. Manual requests remain available. No new practice, analysis of writing, accidental answer or lost paragraph. |
| D14 · M4, F06, F08, Q151–153 | Populate 500 notes including an archived journal, four pins, literal wildcard characters, multiple matching blocks and tags. Double-submit a new note, cancel a linked plan, then explicitly save one. | Stable paging with unique results, three pins initially, authoritative archived day, one save, no side effects on cancel. Unlink preserves schedule. Capture lookup and concurrent-save latency on device. |
| D15 · M4, F05b, F11, Q155, Q253 | Group two alerts, snooze one, stop after OS acceptance, revoke permission, resume, apply both pause scopes and tap an old notification. | No duplicate delivery request or stale data. Neither deadline changes. Contact pause permits eligible private alerts only. Full pause suppresses both. |
| D16 · M5, F10, F10b, Q175–177, Q217, Q233–235 | Use the [December fixture](../design/PRACTICE_HISTORY.md#fictional-fixture), an unselected practice, a linked promise and an impression. Correct Monday in March, retry, then remove it. | After correction, one before, one after, one mixed, one no occasion and three unknown. Removal leaves three answered dates. March, the other practice, plan and impression stay independent. |
| D17 · M5, M6, Q228–235 | Restore old wording, an area-only reference, a historical capacity label and version 1 and 2 answers. Open a week with only an impression. | Preserve text and unknown historical values without creating practices, flags or new reminders. Version groups remain distinct. Impressions can stand alone. |

Run invariant tests on every applicable write and repeat after JSON restore. A successful browser walkthrough cannot establish any native storage result.

## M6 host coverage

The synthetic SQLite tests in `portableBackup.test.ts` and `portableRepositories.test.ts` cover typed field comparison, real repository writes, safety preservation, review flags, invalid input and candidate rollback. The migration suite checks V10 atomic rollback and explicit one-time versus recurring intent backfill. These host tests leave Android SQLCipher, provider behavior, Keystore, biometric prompts, installed upgrades and alarm cancellation pending.
