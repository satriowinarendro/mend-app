# Android notification acceptance tests

**Status.** The matrix describes required coverage, not completed device results. Host tests cover explicit one-time and recurring plan reminders, scoped snooze, private transitions and protected group resolution. Device, recovery and import evidence remains pending. These extend [D15](DATABASE_TESTS.md) and [S05](../architecture/STATE_MANAGEMENT.md#acceptance-checks). The [delivery contract](../architecture/NOTIFICATIONS.md) defines eligibility and proposed pilot defaults.

## First feasibility check

Use a signed, offline installed Mend build with synthetic data and the actual plan editor and detail flow. The first slice covers a one-time plan with an explicitly enabled timed reminder. Do not use a separate probe as proof of the user flow. With the app process absent, observe an eligible request at its selected time. Separately test denied and revoked exact access, denied notification permission, a blocked channel, a full or contact pause, an expired request and a cancelled or completed occurrence. Exercise access recovery and return from Android Settings. Verify no request at launch, no silent inexact fallback and no change to the plan's due time.

Record registration, receiver invocation, visible display and tap handling separately. Android may restrict delivery and DND may silence or suppress presentation according to device settings. Use an eligible positive control. Test that no private content appears and a stale tap cannot write or open an obsolete item. Keep device observations separate from host rule tests. The historical [E3b.1 probe](REMINDER_PROBE.md) tested a different inexact and quiet-hours design.

Inspect the merged release manifest and packaged components. Allow `SCHEDULE_EXACT_ALARM` for explicitly timed plan and transition reminders, `POST_NOTIFICATIONS` where required and `RECEIVE_BOOT_COMPLETED` for recovery. Reject `USE_EXACT_ALARM`, internet access, alarm-clock or battery-exemption dependencies. Inspect logs, alarm extras, notification history, backup rules and the stored delivery snapshot. The receiver must not load journal data or require an unlocked Mend session to access the main database.

## Due-relative alert checks

| Exercise | Expected result |
|---|---|
| Create a plan without a date or time, then add both. | No alert is selected by default. Relative choices require both fields. |
| Select At due time, a before-due preset and Custom in each supported unit. | Show the resolved time. Save one local alert, including when the offset crosses a date boundary. |
| Change the deadline after selecting a relative alert, including across a clock change. | Recalculate from the new deadline using elapsed time. The deadline stays as entered. |
| Open an existing absolute reminder and edit the plan without changing its reminder choice. | Preserve its saved alert time. Changing the choice deliberately replaces it. |
| Deny access, pause, cancel or let the alert expire. | Keep the plan and its deadline. Apply the existing inactive and retry rules. No second alert is scheduled for the deadline. |

Verify the selection and return flow in the browser and on Android. Browser results cannot establish OS permission behavior or notification delivery.

## Test matrix

| Case | Exercise | Required result |
|---|---|---|
| N01 · F01, F11 | Install cleanly. Skip setup, save a plan without an alert, then enable a reminder. Dismiss, deny, allow and revoke on separate runs. | No request on start. One contextual request where supported. No repeat loop. A denied action keeps the plan, honest status and manual controls. |
| N02 · F11 | Mute the Reminders channel, disable app notifications and return through Android Settings. Test with Do Not Disturb. | Respect each OS choice. Do not create a replacement channel or bypass silence. Re-enable only eligible future requests. |
| N03 · F04, F07, Q155 | Two items due together with different alert times, then four items due separately sharing one alert. Snooze one and complete another. | Group by effective alert instant. One private notification per group with the title for the claimed members. Other members, original deadlines and outcomes remain correct. |
| N04 · F05b, Q253 | Mix a contact reminder and private transition. Pause contact, add Pause all, then lift only the full pause. | Private transition alone, then silence, then private transition alone for future slots. No contact cue, catch-up or forced timer. |
| N05 · F05, Q245–253 | Open a transition, skip, dismiss, edit and delete the schedule. Log all four levels and a deliberate repeat. | No automatic entry or pause. Preserve five events, earlier prose, pending reminders and practice wording. |
| N06 · F11 | Enable an explicitly timed one-time plan reminder. Test exact access denial and revocation, notification denial, an explicit pause, expiry and cancellation. Test DND separately. | No launch prompt, silent inexact fallback, early alert or replay after expiry. No suppressed-scope posting. DND follows device settings. Include the positive control above. |
| N07 · F04, F09 | Change day type, consume general slots, manually request journal guidance and enable a transition. | Cap general slots at two by default or three when selected. Manual guidance is unlimited. A notification does not use the proactive question allowance. |
| N08 · F07, F11 | Kill the process without force-stop, reboot, unlock and upgrade the package. Include an already expired slot and a future one. | Observe re-arm behavior before app open. No duplicate or replay. If the OS blocks the receiver, document the limitation and verify foreground repair. |
| N09 · F11 | Force-stop on Android 15 or newer, return manually with a stale stored request and test restricted battery mode separately. | Verify a fresh future alarm is armed on return. Avoid duplicate registrations. Record delayed or suppressed delivery separately from registration. |
| N10 · F07, F11 | Jump the clock, change zone with the app closed, traverse a missing and repeated hour, and include a fixed one-time deadline. | No stale wall-time prompt, duplicate slot or change to a fixed deadline. Verify local eligibility after reopening. |
| N11 · F11, F12 | Tap from a locked cold start and warm app. Deliver the same tap twice. Edit or remove a group member before unlock. | No private payload or preview. At most one navigation. Show only current eligible targets. A stale reference performs no write. |
| N12 · F11, F12b | Restore a valid edited JSON file, cancel a separate restore, then Delete all with an alarm pending and a notification already displayed. | Confirmed restore rejects old tokens and awaits review. Cancellation preserves current requests. Deletion removes snapshot, key, alarm and displayed notifications. |
| N13 · F07, F11 | Interrupt before commit, after commit, after native registration and after claiming an alert. Race a stale publish against Pause all. | SQLite remains authoritative. Never post a blocked or duplicate alert. Repair on return. Retry never recreates the plan. Record a possible skipped claim explicitly. |
| N14 · F11 | Advance through the 30-date horizon, include a distant explicit one-off and trigger delayed general and explicit groups together through both callbacks. | One eligible explicit group wins with no duplicates. Coverage end is accurate. The one-off survives. Reopening replenishes future recurrence without replaying old slots. |

## Current host checks

Run `npm test` and `bash scripts/check-reminders.sh` from the repository root with the pinned dependencies and a JDK installed. The latter checks pure native rules and manifest policy on the host.

| Coverage | Host evidence and current limits | Remaining checks |
|---|---|---|
| N01, N02, N06 | Explicit activation, denied access, retry and pause rules. Native permission and channel checks are implemented. | Android settings, permission revocation, channel, DND and positive delivery controls |
| N03 | Independent occurrence intents and scoped snooze preserve siblings and due times. Pure native rules cover latest-group selection and duplicate suppression. | One visible notification and interruption per group, including simultaneous callbacks |
| N04, N05 | Private transitions survive contact pause, full pause suppresses them, and edits or deletion preserve journal events. Protected capacity writes recheck membership. | Capacity check-in notification, gated picker, Skip and dismissal without a new event |
| N07 | General prompt scheduling and its daily budget remain outside the approved plan and transition slice. | Implement and validate when general prompt policy is approved |
| N08 | Recovery receiver and pure boot and package-replacement clock rules are implemented. Recovery stops at its slot or time bound. | Reboot after unlock, package upgrade, excess slots and foreground repair |
| N09 | Foreground refresh re-arms compatible future requests. | Force-stop, manual return and restricted battery behavior |
| N10 | Host tests cover stale zone suppression and no past catch-up. Automatic rebasing of prepared wall-time slots remains pending. | Clock and zone changes, missing and repeated hours, fixed instants and deliberate review |
| N11 | Protected resolution rejects stale times, completed or deleted targets, denied access and pauses. Native token rules and gated navigation have host tests. | Locked cold start, warm start, duplicate taps and stale taps on Android |
| N12 | Restore and Delete all are planned for E7. | Confirmed and cancelled restore, stale tokens, deletion of keys and requests |
| N13 | Migration rollback, cancellation failure, command retry and guarded transition writes have host tests. Native claims fail closed on write failure. | Process death at each boundary and native races against pauses or edits |
| N14 | Rolling 30-date expansion, long offsets, distant one-offs and prepared coverage are tested. Native rules select the latest still-valid group. General alerts are outside this slice. | Unattended horizon, OS alarm limits, delayed callbacks and future general-versus-explicit arbitration |

The JavaScript scheduler is mocked and the Java checks exercise pure rules. Neither establishes alarm registration, receiver invocation, visible delivery, native token consumption or Android lifecycle behavior. Record those observations separately before declaring the milestone complete. Prepared coverage describes expanded dates only and does not establish OS registration.

## Evidence and release decision

Use a fake clock for the rule matrix, Android integration tests for the receiver and physical devices for delivery, reboot and power behavior. Include the oldest supported Android version, Android 13 permission behavior and Android 15 or newer. Include a device with restrictive battery management where available. Document missing coverage.

Record the fixture ID, signed build, OS, device family, permission and battery state, requested time, observed time or absence, app state, revision match, expected result and actual result. Use synthetic data and relative times in shared reports. Track registration, receiver invocation, visible display and tap handling separately. No runtime telemetry.

Block release on exposed content, suppressed-scope delivery, duplicate actions, altered deadlines, stale access or failure to repair on foreground. Record OS-imposed timing limits honestly. If the adapter cannot enforce explicit pauses, expiry and cancellation with React stopped, do not enable that delivery path.

## Daily practice check-in

| Case | Exercise | Required result |
|---|---|---|
| N15 - F02, F09, F11 | Start with no practices, then select several. Enable one daily time, edit it and switch it off. | Default off. One shared slot per date. No alarm without active practices. Removing the last practice cancels only daily slots. |
| N16 - F11 | Deny notification access, revoke exact access, block the channel and return from settings. Test full and contact pauses separately. | No launch prompt or fallback. Retain the preference, suppress full pause and respect private scope. Reconcile future eligible dates after access returns. |
| N17 - F09, F11 | Tap from locked cold and warm states, then edit, disable, expire or remove practices before opening. Group with a plan or transition. | Authenticate first. Current daily target opens today's Quick check-in without writing. A stale cold open or identifiable stale daily slot returns to Today. An unidentifiable stale warm open preserves the current route. Group members remain independently validated. |
| N18 - F11, F12b | Change the time after a claim, roll back the clock, change zone and cross a daylight saving gap. Restore or delete with a pending or displayed alert. | No second alert for a claimed date. No missing-time catch-up. Imported preference requires review. Delete clears delivery state and displayed notifications. |

Host tests cover scheduling rules, migration and protected resolution. Installed Android testing is still required for system permission, alarm delivery, lock, reboot and tap behavior.

## Category titles and upgrade

| Case | Exercise | Required result |
|---|---|---|
| N19 - F11 | Deliver daily-only, transition-only, plan-only and mixed groups at the same effective instant. Include expired, paused, older and already claimed members. | One notification for the selected instant. Only actually claimed members select the title. Daily only uses Practice check-in, transitions only use Capacity check-in, and plans, mixed or unknown categories use Mend reminder. The body is Ready when you are. |
| N20 - F11, F12 | Upgrade with version 2, 3 and 4 snapshots, a future alarm, a consumed slot and an already displayed alert. Test both delivery before foreground refresh and compatible reconciliation after refresh. | Legacy delivery uses Mend reminder until refreshed. A compatible future alarm gains its category without changing token, slot or history. Posted alerts stay unchanged. No replay or duplicate. Unknown category codes use the generic title and corrupt authenticated state never posts. |
| N21 - F11, F12 | Inspect a locked and unlocked shade, alarm extras, tap intents, logs, encrypted snapshots and backup exclusions. Tap a mixed group and a stale group. | Private visibility and the existing channel remain in force. Only fixed copy is exposed. No record text or labels appear in delivery state. Unlock and resolve current members through the existing destination flow. |

The host Java checks exercise versioned decoding, category retention and selection. The Android upgrade, visibility, actual notification and tap checks remain pending installed-device verification.
