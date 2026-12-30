# Privacy requirements

One local profile. No registration, remote analytics, ads, AI, push tokens, automatic network updates or backend. Bundle fonts and content. Audit the signed release separately from development tooling. Optional partner labels and free text stay inside protected views.

## Manual backup for personal v0.1

Keep the database encrypted on the phone. Manual JSON is the only portable format for this phase. No automatic exports. Require an unlocked session and warn before every export.

> **Save an unencrypted backup?**
>
> Anyone with this file can read or change your journal, notes and plans. Mend’s lock won’t protect it. A cloud folder may sync it. Deleting your data in Mend won’t delete the file.
>
> Cancel · Choose where to save

Offer **Import JSON backup** on setup and in Settings. Show the staged counts and date before replacement. Explain that the file can be edited, ask the user to use only a backup they trust and offer Cancel or Replace local data. Confirm even an empty replacement. Preserve the destination lock and safety pauses. Imported reminders stay off until reviewed. See [file handling and recovery](../architecture/STORAGE_RECOVERY.md#portable-backup).

## Deletion

Delete all requires a separate confirmation. Invalidate pending intents, clear scheduled and delivered notifications, close storage, remove database files, journals, temporary files, keys and UI state. Recover interrupted deletion before showing personal data. Reopen at setup. Independent backup copies remain under the user's control.

## Local reminder privacy

Use only fixed category titles and the fixed body “Ready when you are.” in private notifications. A homogeneous daily practice group uses “Practice check-in” and a homogeneous transition group uses “Capacity check-in”. Plans, mixed groups and unknown categories use “Mend reminder”. These titles disclose only the broad category. Do not include plan, journal or contact content in notification payloads, alarm extras, logs or app-private delivery snapshots. The encrypted snapshot may contain the fixed category code. Keep delivery state minimal and exclude it and its key from backup and transfer. A notification must not unlock Mend or supply a private record to the background receiver.

Request Android exact alarm special access only for an explicitly enabled timed plan reminder or daily practice check-in. Notification permission is separate. Neither is requested at launch. Respect channel settings and Do Not Disturb without bypassing them. Explicit Mend pauses and requests for space still apply independently of Android interruption settings. See [the delivery contract](../architecture/NOTIFICATIONS.md).
