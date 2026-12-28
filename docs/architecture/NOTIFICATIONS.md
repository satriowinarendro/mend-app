# Android local reminders

**v0.1 direction.** Use local, best-effort delivery. Keep reminder rules and outcomes in Mend. Use an Android delivery adapter that can decline to post when an alarm fires late, even if React is asleep. The single-slot feasibility adapter below is under evaluation. Device verification remains required.

A plan due at 7 pm stays due at 7 pm whether the alert arrives late, is snoozed, or never arrives. No notification interaction supplies an outcome, capacity entry, journal answer or weekly evidence. [F01, F05b, F07 and F11](../product/ACCEPTANCE_CRITERIA.md) govern these choices.

## Adapter decision

| Approach | Assessment | Decision |
|---|---|---|
| Pre-scheduled Expo local notifications | Smallest integration. The inspected Android scheduler restores stored requests at boot and falls back to inexact alarms without exact access. Its standard scheduling path does not consult Mend’s quiet hours at the moment a delayed request fires. | Keep as comparison. Adopt only if a pinned build proves the same delivery checks with the app closed, no runtime network dependency and the signed permission audit. |
| Small local Expo module using Android AlarmManager and a receiver | Can check a minimal delivery schedule immediately before showing a generic notification without starting a React screen. Costs Kotlin maintenance, native tests and additional privacy review. | Preferred M4 feasibility test. Keep the app in Expo. Implement one adapter only. |
| Periodic background tasks | Android controls when deferred tasks run. Polling would add lifecycle and battery costs. | Exclude from the delivery path. No always-running service, push backend or battery exemption request. |

**Why the native check matters.** An alert scheduled for 9:55 pm can become eligible for delivery at 10:10 pm after quiet hours start at 10 pm. A check on tap is too late to prevent the interruption. Test this case first. If eligibility cannot be determined, suppress the alert. Never degrade silently to sending through a pause.

**Evidence.** [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/) supports local scheduling. The reviewed `expo-notifications` 58.1.12 [scheduler](https://github.com/expo/expo/blob/5dff6ca95f0855103ea5713ddd13310cbb0810b7/packages/expo-notifications/android/src/main/java/expo/modules/notifications/service/delegates/ExpoSchedulingDelegate.kt) lists saved requests, with [receiver setup](https://github.com/expo/expo/blob/5dff6ca95f0855103ea5713ddd13310cbb0810b7/packages/expo-notifications/android/src/main/java/expo/modules/notifications/service/NotificationsService.kt) for boot and package replacement. This inventory alone cannot prove an alarm is still armed. The [manifest](https://github.com/expo/expo/blob/5dff6ca95f0855103ea5713ddd13310cbb0810b7/packages/expo-notifications/android/src/main/AndroidManifest.xml) and [Gradle dependencies](https://github.com/expo/expo/blob/5dff6ca95f0855103ea5713ddd13310cbb0810b7/packages/expo-notifications/android/build.gradle) also include messaging integration. This does not establish network activity. Inspect the actual merged release manifest and runtime behavior. Pin and recheck versions before adoption.

Use the [local module boundary](https://docs.expo.dev/modules/get-started/) and [required engineering guidance](../development/REQUIRED_SKILLS.md). The device adapter owns platform scheduling and display. Keep it behind the same TypeScript interface as the test fake. The spike must prove closed-app operation, bounded memory and reliable cancellation before adopting a native implementation. Screen navigation goes through the existing access gate. Feature data stays in [encrypted storage](DATABASE.md#plans-occurrences-and-reminders).

## E3b.1 single-slot feasibility adapter

The Android-only local Expo module in `modules/mend-reminders` exposes `createChannel`, `prepare` and `cancel` as asynchronous operations. No screen calls it yet. It prepares one explicit, immutable broadcast PendingIntent using [inexact Android alarms](https://developer.android.com/reference/android/app/AlarmManager#setAndAllowWhileIdle(int,%20long,%20android.app.PendingIntent)). It declares `POST_NOTIFICATIONS` only. Permission UI, boot recovery, exact alarms, general scheduling, grouping, snoozing and tap navigation remain outside this spike.

The receiver checks the stored token and state, the current named zone, the wall and elapsed clocks, the 22:00–07:00 quiet interval and the expiry. A clock discrepancy over two seconds suppresses delivery. The validity interval is at most 60 minutes. The check runs again immediately before posting. The app-private, no-backup snapshot contains only timing, a random token and claim state. Android Keystore AES-GCM protects it. The adapter syncs and reads back [AtomicFile](https://developer.android.com/reference/android/util/AtomicFile) writes before posting. A consumed claim is never replayed. The notification uses the prototype text “You have a reminder.” and is local-only. No private record or database key is passed to the receiver.

The native module keeps its Android code in the app's local modules directory and uses the Expo module definition DSL. The pinned [Expo module guidance](https://github.com/expo/skills/blob/759923e0f388dbdab41d014a47fbf87a74bf6621/plugins/expo/skills/expo-module/SKILL.md), [module configuration reference](https://github.com/expo/skills/blob/759923e0f388dbdab41d014a47fbf87a74bf6621/plugins/expo/skills/expo-module/references/module-config.md) and [Vercel native dependency rule](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills/rules/monorepo-native-deps-in-app.md) informed this boundary. The local module layout follows the installed SDK module shape without adding a scaffolding dependency. Verify autolinking and the release manifest in the actual build. Host timing checks cannot establish physical delivery or OS delay. The [feasibility check](../development/NOTIFICATION_TESTS.md#first-feasibility-check) still requires a positive control and an observed quiet-hour suppression on Android.

## Permission and setup

1. Start with reminders off. Setup, Help and every manual path work offline without notification permission. Settings → Transition reminders starts empty. Lunch and After work are editable examples.
2. On an explicit enable action explain timing limits, create one Android channel named **Reminders** on Android 8+ and request notification permission on Android 13+ when appropriate. Declare `POST_NOTIFICATIONS` and `RECEIVE_BOOT_COMPLETED` for delivery and restart handling. Use a standard private, non-urgent notification. Respect channel settings, silent mode and Do Not Disturb. No lock-screen actions, full-screen intent or exact alarm access.
3. Keep General and Commitment controls inside Mend. A single neutral OS channel allows one alert for a mixed group and avoids exposing categories. When blocked, show “Reminders are off in Android settings.” Offer a settings link only on request. Never recreate a muted channel under another ID.
4. On denial or dismissal keep the plan and requested time. Display delivery as off. Do not prompt on each launch. Recheck when returning from Settings and before posting. On re-enable, consider only future eligible slots.

See Android [runtime permission](https://developer.android.com/develop/ui/compose/notifications/notification-permission) and [channel controls](https://developer.android.com/develop/ui/compose/notifications/channels).

## From saved decision to eligible group

Apply these filters to each member **before** grouping. Evaluate future slots at their proposed delivery time. Check eligibility again at actual delivery and after unlocking.

| Priority | Rule | Result |
|---|---|---|
| 1 | Store replacement, pending deletion, invalid generation, unreviewed import, unavailable delivery state | Suppress. Imported schedules and plan alerts require explicit review. |
| 2 | Pause all, contact pause, request for space or rest | Full pause blocks all. Contact pause blocks contact items and unsolicited suggestions. Allow explicitly requested private transitions. Never lift a pause based on capacity. |
| 3 | Missing permission, blocked channel, disabled category, disabled source or closed occurrence | No active delivery. Keep the source and its deadline. |
| 4 | Quiet hours, expiry or changed clock rules | Use local start inclusive and end exclusive across midnight. Warn during editing and offer another time. Skip blocked slots without catch-up. |
| 5 | General prompt budget | Once enabled, allow two general slots per local day by default, optionally three. Explicit plan, journal and transition requests are separate. No notification reserves a proactive journal question. |

Classify a built-in action by catalog scope. Use an explicit scope for a personal plan. When uncertain, apply contact protection. Never inspect prose. General day overrides change only future general slots. The daily question ceiling stays independent of alert counts.

Use the [plan time rules](DATABASE.md#plans-occurrences-and-reminders). Compare resolved instants, including offsets, rather than just clock labels. Use an immutable source slot per occurrence or schedule. A snooze changes the selected member's effective alert time only. Decline a snooze into quiet hours and offer a permitted time. If the new time coincides with another group, join it.

| Example | Before | After |
|---|---|---|
| Two plans due at 7 pm with reminders at 6:30 and 6:50 | Same due group | Two separate alerts |
| Contact plan due at 7 pm and a private transition, both set to alert at 6:30 | One generic alert | Contact pause retains the private picker alone |
| Two eligible plans share a 6:30 alert | One group | Snoozing A to 6:45 leaves B at 6:30. Completing A removes only its alert. |

## Delivery and reconciliation

**Proposed pilot defaults.** Expand recurring slots over the next 30 local dates on each successful refresh. Also include explicitly dated one-time alerts beyond that window. Keep the next eligible wake-up armed per wake policy. Mixed groups use the explicit request policy. Predetermine each group's validity end as the earliest applicable boundary among the next slot for its source, end of its local day, quiet start and a 60-minute lateness limit. Split validity by member where needed. These values need device and usability tests. A missed alert never becomes a missed plan.

- Keep the confirmed schedule in SQLite. Generate a disposable, app-private, encrypted delivery snapshot with a generation, revision, opaque group tokens, trigger instants, valid intervals, quiet-hour boundaries, clock context, coverage end and consumed-slot markers. No titles, plan IDs, text, contact labels, journal data or database key. Exclude the snapshot and its key from transfer and backup. Test availability after device unlock without bypassing Mend’s app lock. If unavailable, do not post.
- Serialize publication and receiver checks. Before a change that could make a queued alert unsafe, temporarily block the affected delivery snapshot. Persist the domain change and revised intent together. Only after commit publish a complete new snapshot and re-arm. Rebuild from committed state after rollback. A crash with a blocked snapshot suppresses delivery until repair. Never hold a SQLite transaction across platform calls.
- Trial `AlarmManager.setAndAllowWhileIdle` for user-requested reminders and `set` for general nudges. Request no exact-alarm permissions. When an earlier general nudge could defer a later user request in Doze, arm the user-requested wake-up separately. Maintain at most one pending wake-up per policy. Both callbacks enter the same serialized claim path. Use a stable alarm identity per policy so re-arming replaces the previous request. On receipt, validate the active snapshot and actual clock, then claim each eligible slot once before posting. A crash after claim may skip a nudge. Never replay a claimed slot. Re-arm the next future slot for each policy. If several earlier alert times arrive together, suppress stale groups and show at most one still-valid group. Prefer the latest explicit request over a general nudge. Mark the other elapsed groups skipped. Never burst through a backlog.
- On startup, foreground, relevant edits, permission return and after recovery, recompute eligible future slots. Compare desired and published revisions, remove stale scheduled and displayed notifications, and re-arm even if a stored request still exists after a stop. Pressure-test rapid edits. Keep claimed slot tokens across refreshes until expiry. Never regenerate consumed slots after a backward clock change. Compare and advance the publication revision atomically. A stale publish cannot override a newer block. Failed scheduling leaves the plan saved and shows a retry for the reminder only.
- Show coverage through the last prepared date in reminder settings. If a system call fails, surface “Plan saved. Reminder needs attention.” Never describe a requested schedule as delivered. If the app stays closed beyond the recurring window, recurring alerts stop until the next successful refresh. Keep distant one-time alerts independent. Never require opening the app during a conversation. Reassess the horizon if pilot users need longer unattended reminders.

See [Android alarms](https://developer.android.com/develop/background-work/services/alarms), [Doze behavior](https://developer.android.com/training/monitoring-device-state/doze-standby) and [deferred Expo tasks](https://docs.expo.dev/versions/v58.0.0/sdk/background-task/).

## Optional transitions

Use the same generic message for every group, for example “A reminder you set is ready.” An OS tap carries only an opaque, generation-specific group token and revision. Never include a deep link containing private data. Authenticate first, then resolve current members. A valid single transition opens the capacity picker with Skip. Opening, dismissing or skipping writes nothing. Each intentional level tap is its own journal event. Editing a transition leaves previous events intact.

A single plan opens its occurrence, a general cue opens Today and a journal reminder opens today's journal only while current. A mixed group opens a private list of eligible members. A stale tap returns to neutral Today after unlock or setup after deletion. Deduplicate initial responses and live listeners. Snooze and completion require a deliberate in-app action.

## Lifecycle and failure policy

| Event | Expected behavior |
|---|---|
| Ordinary process death | The receiver uses only the prepared delivery snapshot. No dependency on a running JavaScript timer. Never open protected app records from a receiver. |
| Reboot or upgrade | Re-arm future valid slots from the verified snapshot after device unlock when the system permits. Reconcile on foreground regardless. Do not resurrect past alerts. |
| Force-stop or restricted battery mode | Do not promise delivery. Android 15 cancels pending intents on force-stop. Re-arm after the user returns. Never prompt to disable battery protection. |
| Clock change, travel or daylight saving | Recheck actual local time before posting. On a zone mismatch discard stale wall-time deliveries and rebuild on foreground. Preserve fixed instants where quiet hours can be proven. Skip uncertain cases. No change to original journal dates. |
| Lock or stale notification | Generic text only. Mask recent apps. Gate all destinations and reject stale revisions before displaying any detail. |
| Restore or Delete all | Invalidate the old generation before exposing new data. Cancel both wake-ups, remove displayed alerts and discard the old snapshot and key. Failed or cancelled imports leave current schedules intact. |

Android references include [force-stop behavior](https://developer.android.com/about/versions/15/behavior-changes-all), [restricted apps](https://developer.android.com/develop/background-work/background-tasks/bg-work-restrictions) and [system broadcasts](https://developer.android.com/develop/background-work/background-tasks/broadcasts/broadcast-exceptions). Validate these proposals using [N01–N14](../development/NOTIFICATION_TESTS.md) before pilot distribution.
