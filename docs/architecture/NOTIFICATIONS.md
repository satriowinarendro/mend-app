# Android local reminders

Ask in context when enabling a reminder. Handle denial, system revocation and disabled channels without repeat prompting. Use general and commitment categories. Default to two general prompts with an optional third, plus separately requested reminders. Keep quiet hours, pauses and safety rules above notification preferences. Explain when a chosen time falls inside quiet hours and offer another time. Never silently move a deadline.

Use generic copy such as “A reminder you set is ready.” Keep personal data out of title, body, channel names and payload. Carry only an opaque reference and revision. Recheck lock state and target before opening. Snooze changes the alert only. Repeated actions are idempotent.

Reconcile desired jobs with pending OS requests on launch, foreground, edits, permission changes and restore. After JSON import, cancel old jobs and keep imported reminders off until explicitly reviewed. Cancel stale jobs, replace changed jobs and retry failures without duplicating. Test midnight, reboot, daylight saving transitions, travel, battery restrictions, process death and force-stop on a physical device. Keep due items in Today even if delivery is delayed. Avoid exact alarm permissions.

References · [Android permission](https://developer.android.com/develop/ui/compose/notifications/notification-permission) · [Alarm scheduling](https://developer.android.com/develop/background-work/services/alarms) · [Expo](https://docs.expo.dev/versions/latest/sdk/notifications/)

## Optional transitions

Settings → Transition reminders starts empty. Store independent schedules with label, days and local wall time. Lunch and After work are editable examples. These are explicitly requested private reminders. Never schedule, cancel or defer one based on a capacity log. Honor quiet hours, permissions and Pause all. A contact pause still permits this private alert. Show generic copy. Recheck the revision after unlock, then offer a capacity choice or Skip. Dismissal, a stale alert or merely opening the picker saves nothing. Avoid duplicate alerts after rescheduling or restore.
