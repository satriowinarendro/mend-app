# Android notification acceptance tests

**Status.** N01 through N14 are planned and unexecuted. These extend [D15](DATABASE_TESTS.md) and [S05](../architecture/STATE_MANAGEMENT.md#acceptance-checks). The [delivery contract](../architecture/NOTIFICATIONS.md) defines eligibility and proposed pilot defaults.

## First feasibility check

At the start of M4, demonstrate one fictional alert on a signed, offline Android build. Set quiet hours to 10 pm through 7 am. With the React process absent, exercise a 9:55 pm request once before 10 pm and once with delivery deferred until 10:10 pm. The first eligible event may show a single generic notification. The late event must stay silent. Include a positive control so a completely broken receiver cannot pass by suppressing everything. Run a deterministic receiver test as well as a physical timing trial. Distinguish an injected delay from an observed OS delay.

Verify the merged release manifest after adding notification dependencies. Require no internet, exact-alarm, alarm-clock or battery-exemption dependency. Inspect startup, logs, alarm extras, notification history, device backup rules and the stored delivery snapshot. Reject a design that loads journal data for delivery or needs an unlocked app session to access the main database in the background.

## Test matrix

| Case | Exercise | Required result |
|---|---|---|
| N01 · F01, F11 | Install cleanly. Skip setup, save a plan without an alert, then enable a reminder. Dismiss, deny, allow and revoke on separate runs. | No request on start. One contextual request where supported. No repeat loop. A denied action keeps the plan, honest status and manual controls. |
| N02 · F11 | Mute the Reminders channel, disable app notifications and return through Android Settings. Test with Do Not Disturb. | Respect each OS choice. Do not create a replacement channel or bypass silence. Re-enable only eligible future requests. |
| N03 · F04, F07, Q155 | Two items due together with different alert times, then four items due separately sharing one alert. Snooze one and complete another. | Group by effective alert instant. One generic notification per group. Other members, original deadlines and outcomes remain correct. |
| N04 · F05b, Q253 | Mix a contact reminder and private transition. Pause contact, add Pause all, then lift only the full pause. | Private transition alone, then silence, then private transition alone for future slots. No contact cue, catch-up or forced timer. |
| N05 · F05, Q245–253 | Open a transition, skip, dismiss, edit and delete the schedule. Log all four levels and a deliberate repeat. | No automatic entry or pause. Preserve five events, earlier prose, pending reminders and practice wording. |
| N06 · F11 | Cross quiet start and end, including midnight and an overnight pause. Delay a valid wake into quiet hours, then wake after the window. | No early alert, quiet-time display or delayed replay after expiry. Include the positive control above. |
| N07 · F04, F09 | Change day type, consume general slots, manually request journal guidance and enable a transition. | Cap general slots at two by default or three when selected. Manual guidance is unlimited. A notification does not use the proactive question allowance. |
| N08 · F07, F11 | Kill the process without force-stop, reboot, unlock and upgrade the package. Include an already expired slot and a future one. | Observe re-arm behavior before app open. No duplicate or replay. If the OS blocks the receiver, document the limitation and verify foreground repair. |
| N09 · F11 | Force-stop on Android 15 or newer, return manually with a stale stored request and test restricted battery mode separately. | Verify a fresh future alarm is armed on return. Avoid duplicate registrations. Record delayed or suppressed delivery separately from registration. |
| N10 · F07, F11 | Jump the clock, change zone with the app closed, traverse a missing and repeated hour, and include a fixed one-time deadline. | No stale wall-time prompt, duplicate slot or change to a fixed deadline. Verify local eligibility after reopening. |
| N11 · F11, F12 | Tap from a locked cold start and warm app. Deliver the same tap twice. Edit or remove a group member before unlock. | No private payload or preview. At most one navigation. Show only current eligible targets. A stale reference performs no write. |
| N12 · F11, F12b | Restore a valid edited JSON file, cancel a separate restore, then Delete all with an alarm pending and a notification already displayed. | Confirmed restore rejects old tokens and awaits review. Cancellation preserves current requests. Deletion removes snapshot, key, alarm and displayed notifications. |
| N13 · F07, F11 | Interrupt before commit, after commit, after native registration and after claiming an alert. Race a stale publish against Pause all. | SQLite remains authoritative. Never post a blocked or duplicate alert. Repair on return. Retry never recreates the plan. Record a possible skipped claim explicitly. |
| N14 · F11 | Advance through the 30-date horizon, include a distant explicit one-off and trigger delayed general and explicit groups together through both callbacks. | One eligible explicit group wins with no duplicates. Coverage end is accurate. The one-off survives. Reopening replenishes future recurrence without replaying old slots. |

## Evidence and release decision

Use a fake clock for the rule matrix, Android integration tests for the receiver and physical devices for delivery, reboot and power behavior. Include the oldest supported Android version, Android 13 permission behavior and Android 15 or newer. Include a device with restrictive battery management where available. Document missing coverage.

Record the fixture ID, signed build, OS, device family, permission and battery state, requested time, observed time or absence, app state, revision match, expected result and actual result. Use synthetic data and relative times in shared reports. Track registration, receiver invocation, visible display and tap handling separately. No runtime telemetry.

Block release on exposed content, suppressed-scope delivery, duplicate actions, altered deadlines, stale access or failure to repair on foreground. Record OS-imposed timing limits honestly. If the adapter cannot enforce quiet hours with React stopped, revisit the adapter before enabling that delivery path.
