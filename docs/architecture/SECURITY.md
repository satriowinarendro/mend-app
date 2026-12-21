# Security review

Follow the [storage and recovery protocol](STORAGE_RECOVERY.md) for key loss, manual JSON export, interrupted replacement and deletion. Verify with [D01 to D08](../development/DATABASE_TESTS.md#native-foundation-and-recovery).

Threats include casual access to an unlocked device, lock-screen disclosure, lost backup files, accidental OS transfer, sensitive logs and stale local reminders. Do not promise protection against a compromised device or coercion.

- Use SQLCipher and a random database key protected by SecureStore. Require a native build and verify encryption on disk. Treat the optional biometric entry lock separately from database encryption. Handle unavailable authentication and changed enrollment without wiping the database.
- Mask recent-app previews on background. Gate notification destinations and destructive operations. Keep private text out of logs, debug state, screenshots in tests and crash reporting.
- Personal v0.1 uses manual plaintext JSON. Explain disclosure and modification risks before export. Device encryption and the app lock do not protect that file. Never export keys. Reassess encrypted backups before wider testing.
- On import validate limits, version, schema and references in staging. Preview validated counts after local access checks. Never imply that JSON validates authorship or prevents tampering. Confirm replacement, rekey for this device and swap atomically with crash recovery. Preserve the original on failure. Reconcile alerts after success.
- Exclude databases, journals, keys and temporary files from cloud backup and device transfer. Verify [Android backup behavior](https://developer.android.com/identity/data/autobackup) on target devices. Block release if the merged manifest permits internet access or tests reveal background transmission.
