# Security review

Follow the [storage and recovery protocol](STORAGE_RECOVERY.md) for key loss, encrypted export, interrupted replacement and deletion. Verify with [D01 to D08](../development/DATABASE_TESTS.md#native-foundation-and-recovery).

Threats include casual access to an unlocked device, lock-screen disclosure, lost backup files, accidental OS transfer, sensitive logs and stale local reminders. Do not promise protection against a compromised device or coercion.

- Use SQLCipher and a random database key protected by SecureStore. Require a native build and verify encryption on disk. Treat the optional biometric entry lock separately from database encryption. Handle unavailable authentication and changed enrollment without wiping the database.
- Mask recent-app previews on background. Gate notification destinations and destructive operations. Keep private text out of logs, debug state, screenshots in tests and crash reporting.
- Use a maintained, reviewed password-based authenticated encryption library for manual backups. Select and test the native library before shipping. Version the envelope. Never include a device-bound key or store the export passphrase.
- On import validate limits, integrity, version, schema and references in staging. Preview counts only after authentication. Confirm replacement, rekey for this device and swap atomically with crash recovery. Preserve the original on failure. Reconcile alerts after success.
- Exclude databases, journals, keys and temporary files from cloud backup and device transfer. Verify [Android backup behavior](https://developer.android.com/identity/data/autobackup) on target devices. Block release if the merged manifest permits internet access or tests reveal background transmission.
