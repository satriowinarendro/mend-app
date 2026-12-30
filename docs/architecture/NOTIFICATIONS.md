# Android local reminders

**v0.1 direction.** The owner chose exact timing for explicitly timed plan reminders. Mend has no quiet-hours setting in v0.1. Android Do Not Disturb (DND), channel settings and notification permission remain under the user's control. DND can silence or suppress presentation according to device settings. Exact scheduling does not bypass DND or guarantee visible delivery.

A plan due at 7 pm stays due at 7 pm whether the alert arrives late, is snoozed, or never arrives. No notification interaction supplies an outcome, capacity entry, journal answer or weekly evidence. [F01, F05b, F07 and F11](../product/ACCEPTANCE_CRITERIA.md) govern these choices.

## First real in-Mend slice

This describes the initial one-time plan slice. The current M4 implementation also covers the recurring and transition flows below.

Connect one explicitly enabled, timed one-time plan reminder to the existing plan editor and detail flow. Saving a plan alone never enables a reminder. Store the requested reminder time independently of the due time and keep the plan usable when delivery is unavailable. A saved preference remains dormant until explicitly activated. Do not activate imported reminders without review.

- Use Android's [exact alarm access](https://developer.android.com/develop/background-work/services/alarms) for this explicit plan request. Declare `SCHEDULE_EXACT_ALARM` as special access on supported Android versions. Do not use `USE_EXACT_ALARM`, alarm-clock APIs, battery exemptions or an inexact fallback. Check access before scheduling and again when returning from system settings. Android versions before API 31 do not have this special-access gate.
- Request exact access only in the context of the person's explicit reminder action. Android owns the special-access settings screen. Ask for [notification permission](https://developer.android.com/develop/ui/compose/notifications/notification-permission) separately when required on Android 13 and later. Do not request either at launch. Respect blocked app notifications and the Reminders channel. Never recreate a muted channel under another ID.
- If access is denied, dismissed or revoked, keep the plan and requested time, show delivery as inactive, and offer a deliberate retry through the applicable system settings. Never silently change timing or substitute inexact delivery. Recheck on foreground and before scheduling or posting. Android cancels pending exact alarms on revocation. Reconcile only future, still-eligible requests when access returns.
- Preserve explicit full and contact pauses, requests for space, and the plan's contact scope. Recheck eligibility at delivery and after unlock. Full pause blocks all alerts. Contact pause and space requests block contact alerts. Capacity changes never lift a pause or alter a plan. Missing or uncertain protected delivery state suppresses posting.
- Use a standard private notification with fixed category copy and no plan, journal or contact text. Respect Android notification and channel settings. No full-screen intent, DND bypass or lock-screen actions. The first slice may show a generic notification without a target payload. Target-specific navigation remains planned. Any future destination must pass the app's access gate and reject cancelled, completed, expired or stale requests without writing records.
- Store only the minimum opaque delivery state in app-private storage outside backup and transfer. Do not pass private records or database keys to the receiver. A receiver must check current eligibility before posting and must not require an unlocked Mend session or open the protected database. Preserve cancellation and revision checks across edits and pause changes.

The first slice needs a real installed-Mend test with the app process absent for eligible delivery, denial, revocation, paused, expired and cancelled requests. Host tests cover deterministic rules and state transitions only. Record registration, receiver invocation, visible display and tap behavior separately. No device result is implied by this specification. See [notification checks](../development/NOTIFICATION_TESTS.md#first-feasibility-check).

## Due-relative plan alerts

The plan editor can request one alert at the due time or an elapsed offset before it. Require a dated and timed plan. New plans have no alert by default. Presets and Custom minutes, hours, days or weeks resolve to a single alert instant. Display the resolved time for review. A deadline edit recalculates the relative alert from the new deadline, including across daylight saving changes. Existing absolute reminders retain their saved clock time when the due time changes. Moving the plan to another date uses that date at the saved reminder time. No second alert is scheduled for the deadline. The existing access, pause, expiry and cancellation rules still apply.

## Recurring plans and private transitions

The current implementation expands explicitly activated recurring plan reminders and transition schedules over 30 local dates on a successful refresh. A relative plan alert can precede its due date by up to 52 weeks, so expansion follows the alert window. Dated one-time alerts remain independent of the window. Settings shows the last fully prepared date. If Mend stays closed beyond the prepared window, later recurring alerts wait for a refresh. The 30-date horizon remains a pilot assumption. Prepared dates do not establish OS registration or delivery.

- A saved reminder choice remains dormant until activated. Existing one-time activations survive the schema upgrade. Older repeating preferences do not activate automatically. An activated series beyond the current window remains enabled and is prepared on a later refresh.
- Each occurrence has its own source slot. An edit to one occurrence keeps that identity. A future edit preserves addressed exceptions and outcomes and replaces untouched projections. Completing or cancelling an occurrence removes only its alert.
- Snooze moves the selected alert by 10 minutes from the later of now or its effective alert time, provided the new time fits the original validity interval. The deadline, reminder preference and outcome remain unchanged. A retry of the same command cannot snooze twice.
- Transition reminders start empty. Settings stores each private label, local time, repeat days and enabled state. An explicit enable uses the same exact-access and notification-permission checks as timed plan reminders. A contact pause still allows an eligible private transition. A full pause blocks it. No capacity entry or pause is created by delivery.
- Each prepared member uses an opaque native slot and an individual exact alarm. Under a native lock, the receiver claims eligible equal-time members with one random group token before posting one notification with the fixed title for the claimed members. Delayed groups use the latest still-valid instant. Platform alarm limits and interruption behavior still need device verification. A failed registration remains an inactive request needing attention.
- Native delivery scans and new slot creation are bounded to 256 stored slots. Consumed history is retained to prevent replay, so historical slots can reach this limit even when few alarms remain active. Registration then fails explicitly. Safe history reclamation and an indexed delivery design remain pending before sustained use. Do not delete consumed markers without a replacement replay safeguard.
- On a zone mismatch, existing prepared slots fail closed. Deliberate review can replace a plan reminder. A transition can be disabled and enabled again to rebuild its slots in the current zone. Automatic rebasing of already prepared slots is not implemented. Nonexistent recurring wall times are skipped and repeated times use the earlier offset.

The protected group resolver checks the native token and current records on the serialized storage queue. It discards expired, paused, disabled, changed or unavailable members. It returns private targets only after the setup and access gate. An explicit capacity tap rechecks the native group and current transition on that same queue before saving the event. Opening a group or transition creates no capacity event. See [notification checks](../development/NOTIFICATION_TESTS.md) for host and device evidence.

The Android recovery receiver handles boot completion after device unlock and package replacement. It attempts to re-arm only future, authorized, unconsumed snapshots with a trusted clock and matching zone. Recovery is bounded to 128 stored slots and six seconds of elapsed processing. Inaccessible, ambiguous or excess state waits for foreground reconciliation. No receiver opens the protected database or posts during recovery. These paths have host rule coverage and still require installed-device verification.

## Broader planned scheduling

The following rules describe the broader scheduling design. The current implementation covers recurring plans, private transitions and plan snooze as described above. General prompt timing, recovery and the recurrence horizon still require validation. Explicitly requested timed plan reminders use exact access.

### From saved decision to eligible group

Apply these filters to each member **before** grouping. Evaluate future slots at their proposed delivery time. Check eligibility again at actual delivery and after unlocking.

| Priority | Rule | Result |
|---|---|---|
| 1 | Store replacement, pending deletion, invalid generation, unreviewed import, unavailable delivery state | Suppress. Imported schedules and plan alerts require explicit review. |
| 2 | Pause all, contact pause, request for space or rest | Full pause blocks all. Contact pause blocks contact items and unsolicited suggestions. Allow explicitly requested private transitions. Never lift a pause based on capacity. |
| 3 | Missing permission, blocked channel, disabled category, disabled source or closed occurrence | No active delivery. Keep the source and its deadline. |
| 4 | Expiry or changed clock rules | Recheck time and zone. Skip expired or uncertain slots without catch-up. Mend has no quiet hours in v0.1. |
| 5 | General prompt budget | Once enabled, allow two general slots per local day by default, optionally three. Explicit plan, journal and transition requests are separate. No notification reserves a proactive journal question. |

Classify a built-in action by catalog scope. Use an explicit scope for a personal plan. When uncertain, apply contact protection. Never inspect prose. General day overrides change only future general slots. The daily question ceiling stays independent of alert counts.

Use the [plan time rules](DATABASE.md#plans-occurrences-and-reminders). Compare resolved instants, including offsets, rather than just clock labels. Use an immutable source slot per occurrence or schedule. A snooze changes the selected member's effective alert time only. Apply explicit pauses and expiry to a snooze. Never silently change the deadline. If the new time coincides with another group, join it.

| Example | Before | After |
|---|---|---|
| Two plans due at 7 pm with reminders at 6:30 and 6:50 | Same due group | Two separate alerts |
| Contact plan due at 7 pm and a private transition, both set to alert at 6:30 | One generic alert | Contact pause retains the private picker alone |
| Two eligible plans share a 6:30 alert | One group | Snoozing A to 6:45 leaves B at 6:30. Completing A removes only its alert. |

### Delivery and reconciliation

**Proposed pilot defaults for broader scheduling.** Expand recurring slots over the next 30 local dates on each successful refresh. Also include explicitly dated one-time alerts beyond that window. Keep the next eligible wake-up armed per wake policy. Mixed groups use the explicit request policy. Predetermine each group's validity end as the earliest applicable boundary among the next slot for its source, end of its local day and a 60-minute lateness limit. Split validity by member where needed. These values need device and usability tests. A missed alert never becomes a missed plan.

- Keep the confirmed schedule in SQLite. Generate a disposable, app-private, encrypted delivery snapshot with a generation, revision, opaque group tokens, trigger instants, valid intervals, clock context, coverage end and consumed-slot markers. No titles, plan IDs, text, contact labels, journal data or database key. Exclude the snapshot and its key from transfer and backup. Test availability after device unlock without bypassing Mend’s app lock. If unavailable, do not post.
- Serialize publication and receiver checks. Before a change that could make a queued alert unsafe, temporarily block the affected delivery snapshot. Persist the domain change and revised intent together. Only after commit publish a complete new snapshot and re-arm. Rebuild from committed state after rollback. A crash with a blocked snapshot suppresses delivery until repair. Never hold a SQLite transaction across platform calls.
- Use exact access for explicitly timed plan and transition reminders without an inexact fallback. The timing policy for general reminders remains a separate decision. Keep wake-up identities stable so re-arming replaces the previous request. The current native callbacks enter the same serialized claim path. On receipt, validate the active snapshot and actual clock, then claim each eligible slot once before posting. A crash after claim may skip a nudge. Never replay a claimed slot. If several earlier alert times arrive together, suppress stale groups and show at most one still-valid group. The broader design prefers the latest explicit request over a general nudge. General scheduling is outside the current implementation. Never burst through a backlog.
- On startup, foreground, relevant edits, permission return and after recovery, recompute eligible future slots. Compare desired and published revisions, remove stale scheduled and displayed notifications, and re-arm even if a stored request still exists after a stop. Pressure-test rapid edits. Keep claimed slot tokens across refreshes until expiry. Never regenerate consumed slots after a backward clock change. Compare and advance the publication revision atomically. A stale publish cannot override a newer block. Failed scheduling leaves the plan saved and shows a retry for the reminder only.
- Show coverage through the last prepared date in reminder settings. If a system call fails, surface “Plan saved. Reminder needs attention.” Never describe a requested schedule as delivered. If the app stays closed beyond the recurring window, recurring alerts stop until the next successful refresh. Keep distant one-time alerts independent. Never require opening the app during a conversation. Reassess the horizon if pilot users need longer unattended reminders.

See [Android alarms](https://developer.android.com/develop/background-work/services/alarms), [Doze behavior](https://developer.android.com/training/monitoring-device-state/doze-standby) and [deferred Expo tasks](https://docs.expo.dev/versions/v58.0.0/sdk/background-task/).

### Optional transitions

Use the fixed body “Ready when you are.” and the category title described below. An OS tap carries only an opaque, generation-specific group token and revision. Never include a deep link containing private data. Authenticate first, then resolve current members. A valid single transition opens the capacity picker with Skip. Opening, dismissing or skipping writes nothing. Each intentional level tap is its own journal event. Editing a transition leaves previous events intact.

A single plan opens its occurrence, a general cue opens Today and a journal reminder opens today's journal only while current. A mixed group opens a private list of eligible members. A stale cold open returns to neutral Today after unlock or setup after deletion. An unidentifiable stale warm open preserves the current route. Deduplicate initial responses and live listeners. Snooze and completion require a deliberate in-app action.

### Lifecycle and failure policy

| Event | Expected behavior |
|---|---|
| Ordinary process death | The receiver uses only the prepared delivery snapshot. No dependency on a running JavaScript timer. Never open protected app records from a receiver. |
| Reboot or upgrade | The recovery receiver attempts to re-arm future valid slots from the verified snapshot after device unlock when the system permits. Reconcile on foreground regardless. Do not resurrect past alerts. Installed-device verification remains pending. |
| Force-stop or restricted battery mode | Do not promise delivery. Android 15 cancels pending intents on force-stop. Re-arm after the user returns. Never prompt to disable battery protection. |
| Clock change, travel or daylight saving | Recheck actual local time before posting. On a zone mismatch suppress stale prepared deliveries until deliberate review. Automatic wall-time rebuilding on foreground remains pending. Preserve fixed instants and original journal dates. Skip uncertain cases. |
| Lock or stale notification | Fixed category copy only, without private content. Mask recent apps. Gate all destinations and reject stale revisions before displaying any detail. |
| Restore or Delete all | Invalidate the old generation before exposing new data. Cancel pending wake-ups, remove displayed alerts and discard the old snapshot and key. Failed or cancelled imports leave current schedules intact. |

Android references include [force-stop behavior](https://developer.android.com/about/versions/15/behavior-changes-all), [restricted apps](https://developer.android.com/develop/background-work/background-tasks/bg-work-restrictions) and [system broadcasts](https://developer.android.com/develop/background-work/background-tasks/broadcasts/broadcast-exceptions). Validate these broader proposals using [N01–N14](../development/NOTIFICATION_TESTS.md) before pilot distribution.

## Historical E3b.1 single-slot feasibility adapter

The Android-only local Expo module in `modules/mend-reminders` exposes `createChannel`, `prepare` and `cancel` as asynchronous operations. At that checkpoint, no screen called it. It prepares one explicit, immutable broadcast PendingIntent using [inexact Android alarms](https://developer.android.com/reference/android/app/AlarmManager#setAndAllowWhileIdle(int,%20long,%20android.app.PendingIntent)). It declares `POST_NOTIFICATIONS` only. Permission UI, boot recovery, exact alarms, general scheduling, grouping, snoozing and tap navigation were outside this spike.

The receiver checks the stored token and state, the current named zone, the wall and elapsed clocks, the 22:00–07:00 quiet interval and the expiry. A clock discrepancy over two seconds suppresses delivery. The validity interval is at most 60 minutes. The check runs again immediately before posting. The app-private, no-backup snapshot contains only timing, a random token and claim state. Android Keystore AES-GCM protects it. The adapter syncs and reads back [AtomicFile](https://developer.android.com/reference/android/util/AtomicFile) writes before posting. A consumed claim is never replayed. The notification uses the prototype text “You have a reminder.” and is local-only. No private record or database key is passed to the receiver.

The native module keeps its Android code in the app's local modules directory and uses the Expo module definition DSL. The pinned [Expo module guidance](https://github.com/expo/skills/blob/759923e0f388dbdab41d014a47fbf87a74bf6621/plugins/expo/skills/expo-module/SKILL.md), [module configuration reference](https://github.com/expo/skills/blob/759923e0f388dbdab41d014a47fbf87a74bf6621/plugins/expo/skills/expo-module/references/module-config.md) and [Vercel native dependency rule](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills/rules/monorepo-native-deps-in-app.md) informed this boundary. The local module layout follows the installed SDK module shape without adding a scaffolding dependency. Verify autolinking and the release manifest in the actual build. Host timing checks cannot establish physical delivery or OS delay. The historical feasibility check required a positive control and quiet-hour suppression. The current v0.1 owner decision supersedes that quiet-hour policy. See [current device checks](../development/NOTIFICATION_TESTS.md#first-feasibility-check).

## Native candidate index

An authenticated no-backup index enumerates at most 256 candidate slots. The per-slot authenticated snapshot remains the delivery authority. Expired or cancelled candidates can be retired after invalidating their snapshots and cancelling their platform registrations. Historical per-slot replay evidence is retained until lifecycle deletion. A missing index is rebuilt from authoritative snapshots under the delivery lock. A corrupt index fails closed until recovery. The boot repair limit is 128 candidates, and each slot retains at most 64 distinct consumed triggers. Historical files and keys can grow until deletion. Physical Android testing remains necessary for index migration, Keystore errors, alarm cancellation and reset.

## Daily practice check-in

The optional daily check-in uses one local time for all active practices. It is off by default and stays dormant after import until the person explicitly reviews it. A schedule can be edited or disabled without changing practice history or journal entries. With no active practices, no daily alarm is armed. A full pause suppresses the explicitly requested private check-in. Contact pauses and rest days retain the existing private capacity behavior.

The app prepares up to 30 local dates using the existing exact alarm adapter, private notification, grouping and 60-minute maximum validity. A missing local time during a daylight saving change is skipped. A repeated time resolves to the earlier instant. A change of time zone invalidates the old wall-time slots and they are rebuilt on foreground reconciliation. There is no catch-up for elapsed dates. The same date retains its native claim across time edits and off/on changes, so it cannot post twice. Coverage describes prepared dates and does not guarantee delivery.

Only an explicitly enabled timed check-in may request exact alarm access. Notification permission remains separate. Both are optional and neither is requested at launch. The native notification carries the same opaque group identifier as a plan or transition reminder. After the access gate, the app verifies the current date, active practices, reviewed schedule, revision, time, expiry and pause policy. A valid single daily target opens today's journal with Quick check-in available. If no eligible targets remain, an identifiable stale daily slot returns to Today. Identification matches the opaque slot against the protected schedule without adding notification data. An empty or unidentifiable warm response preserves the current route. Opening the picker writes no answer or journal entry.

## Notification titles and snapshot compatibility

Select the title after claiming the eligible members at the latest still-valid instant. Suppressed, expired, paused and already claimed members do not contribute to the title.

| Claimed members | Title |
|---|---|
| Daily practice only | Practice check-in |
| Capacity transitions only | Capacity check-in |
| Plans only, any mixed group, or any unknown category | Mend reminder |

Every notification uses the body “Ready when you are.” The title and body are Android string resources. The existing private visibility, local-only flag, channel, alert behavior and opaque tap group remain unchanged. The category comes from the protected coordinator's existing plan, transition or daily kind. No text, labels or record identifiers enter the snapshot, alarm extras or tap payload.

The authenticated no-backup snapshot format is version 5 and stores one fixed category code. Versions 2, 3 and 4 decode as generic. A valid compatible future ARMED snapshot is updated in place during foreground reconciliation, preserving its token, slot, clocks and consumed history. A previously posted notification is unchanged. An existing alarm may fire with the generic title before the first foreground refresh after upgrade. Unknown category codes use the generic title. Invalid formats and failed authentication remain closed to delivery. State changes, claims, rebases and open markers retain the category. No database migration or portable backup change is required.
