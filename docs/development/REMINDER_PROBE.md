# Reminder delivery feasibility probe

This is an E3b.1 single-slot experiment for F11 and N06. The Java gate and manifest fixtures run on the host with `bash scripts/check-reminders.sh`. They exercise the production gate, including the 21:55 positive control, 22:10 quiet-hour suppression, expiry, early delivery, changed clocks and zones, invalid state, and replay. They do not establish Android delivery.

## Separate signed probe

Use a disposable emulator or test device with synthetic data. The normal APK contains no instrumentation or diagnostic bridge. The separately installed test-only APK uses the same disposable signer and invokes the target's native adapter through instrumentation. It can schedule a real inexact alarm, read the minimal snapshot state, or clear it. A delayed trial replaces the same immutable `PendingIntent` with an inexact alarm at the chosen later instant. This deliberately injected delay does not demonstrate that Android naturally delayed an alarm.

Build and audit the disposable target APK first using the [local verification procedure](../../AGENTS.md#local-verification-before-every-push). Use the same generated `android/app/debug.keystore` for the probe. The build script rejects other signer subjects. Keep both APKs and the signer outside Git.

```bash
bash scripts/build-reminder-probe.sh android/app/debug.keystore test-output/reminder-probe.apk
adb install -r android/app/build/outputs/apk/release/app-release.apk
adb install -r -t test-output/reminder-probe.apk
```

For Android 13 and later, grant the permission on the disposable device. Confirm the Reminders channel is enabled in Android settings. Use a device in a known time zone, disable automatic time for the trial, and set the local clock before preparing the alarm. Keep the clock and zone unchanged after preparation. Restore automatic time afterward.

```bash
adb shell pm grant dev.mend.foundation android.permission.POST_NOTIFICATIONS
adb shell date '+%s %z %Z'
```

Compute epoch milliseconds for the device's local date and zone. The example below uses UTC and assumes the device is already set to that date and zone. Set the three values to match the trial day. Prepare before 21:55, with quiet hours from 22:00 to 07:00 and expiry after 22:10.

```bash
TRIGGER_MS=$(python3 -c 'from datetime import datetime, timezone; print(int(datetime(2026, 12, 27, 21, 55, tzinfo=timezone.utc).timestamp()*1000))')
DELAY_MS=$(python3 -c 'from datetime import datetime, timezone; print(int(datetime(2026, 12, 27, 22, 10, tzinfo=timezone.utc).timestamp()*1000))')
EXPIRY_MS=$(python3 -c 'from datetime import datetime, timezone; print(int(datetime(2026, 12, 27, 22, 15, tzinfo=timezone.utc).timestamp()*1000))')
PROBE=dev.mend.reminderprobe/.ProbeInstrumentation
adb shell am instrument -w -e mode prepare -e trigger "$TRIGGER_MS" -e expiry "$EXPIRY_MS" "$PROBE"
adb shell am kill dev.mend.foundation
adb shell pidof dev.mend.foundation
```

The last command should show no process. If it remains, investigate before claiming closed-process coverage. Do not force-stop the target because force-stop can cancel alarms. Observe the notification drawer without opening Mend. Record the actual delivery time and whether the generic message “You have a reminder.” appeared. After observing, use the status command to inspect the snapshot.

```bash
adb shell am instrument -w -e mode status "$PROBE"
adb shell am instrument -w -e mode cancel "$PROBE"
```

The positive control passes only if the message appears before quiet hours and the state is `POSTED`. An inexact alarm may arrive late or never arrive. A `POSTED` state records the notification service call and does not prove visible display. Capture the drawer observation separately.

Repeat from a clean trial before 21:55, adding `-e deliver "$DELAY_MS"` to the prepare command. After preparation, kill the background process as above. At or after 22:10, observe the drawer and then read status. The delayed case passes when the receiver ran and the state is `SUPPRESSED` with no message. An `ARMED` state means delivery has not been demonstrated. Instrumentation can stop the target when it starts, so never run status while waiting for the alarm. Keep any natural OS-delay trial separate from this injected-delay trial.

Record the signed APK hashes, device and Android version, permission and battery settings, requested and observed times, closed-process evidence, snapshot state and visible result. Repeat on the oldest supported Android version and Android 15 or newer. Uninstall the probe after testing and remove the target's pending slot with `mode cancel`. Physical delivery and power behavior remain unverified until a device trial is completed.
