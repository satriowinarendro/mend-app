# Screen inventory

| Surface | Primary interaction | Alternate or failure state |
|---|---|---|
| Welcome and privacy | Start setup or restore | Explain app lock limits and readable JSON files |
| Practice discovery | Optional preferences → situations → suggestion, or browse directly | Skip, go back, no answers, no eligible match |
| My practices | Open from Today, view or edit the main practice, manage up to two others, browse saved choices | No practice yet, swap at limit, cancelled changes |
| Routine editor | Select days, time windows, preview habits | Conflicting windows, skip |
| Settings → Capacity reminders | Add, edit, enable, disable or delete a private schedule with a label, local time and repeat days | Empty by default, permission denied, paused, changed zone or retry |
| Reminder permission | Explain and opt in from an explicit reminder action. Android owns exact-access settings and notification permission. | Denied, revoked, disabled channel, skip, return from Settings and retry |
| Today | Log capacity, manage reminders, open the next plan or practice, and access Journal and Review my week under Reflect | Empty, all done, absent, paused, stale day, storage error |
| My capacity · Today and journal | One tap saves a timed moment. Optional thought or Undo. | No entry, multiple entries, edit one or remove one |
| Plans | See dated groups, promises and repeats | No active habits |
| Plan editor | Set action, optional time, promise, reminder and recurrence. Show the cue for a habit. Keep smaller practice examples in details. | Disabled day, excessive plan warning, reminder inactive without required access |
| Notes | Search, add detail or create from note | No matches, cancelled conversion |
| Plan detail | Change due time or outcome, or snooze an eligible alert by 10 minutes | Overdue, snoozed, already resolved |
| Add sheet | Plan something or Save a note | Unsaved text, retry safely |
| Daily journal | Shared dated note and daily dot chart. Today opens for writing. Earlier days open for reading with Edit. Previous and Next skip empty dates. | Empty, autosaving, saved, retry, reopen, previous date, archived |
| Today · Review my week | Open the dates behind journal answers and plans. Optionally assess the week | With zero records allow a self-assessment or exit |
| Weekly adjustment | Preview impact and accept | Edit or dismiss |
| Pause reminders and Help | Pause prompts, choose Rest today or end rest, leave or access guidance | Remain paused without countdown, retry a failed save |
| Settings and lock | Change privacy, routine or notifications | Authentication cancelled, permission revoked |
| Backup and restore | [Warn and save JSON](../privacy/PRIVACY_REQUIREMENTS.md), or choose, validate, preview and confirm replacement | Unsupported version, malformed file, low space, review imported reminders |
| Delete all | Review scope and confirm separately | Cancel, interrupted cleanup, clean restart |

Use a single light theme. Include keyboard visibility, TalkBack labels, long text, blocked access and a retry path for every persisted edit. Do not show a sensitive preview while loading.

## Additional surfaces Q211 to Q217

- Journal controls. Quick check-in opens practice questions. Help me write offers a single question, browse by topic or a template. Browse catalog questions without activating. Preview, cancel and return to writing.
- Journal context actions. Create a plan or Find a practice. No automatic effects.
- History. List by practice, including saved practices and other answers. Open a week and an original day. Editing keeps the original date visible. Include a zero-record state and a save retry with draft preservation.

Settings → Capacity reminders opens an optional list of schedules. See [capacity](CAPACITY.md). For explicitly timed plan reminders, use the existing contextual reminder controls and return from Android-owned settings. Do not request access at launch. Keep previously saved preferences dormant until deliberately activated. New custom screens or layout changes require owner approval.

A generic reminder opens only after setup and the access gate. A current single plan opens its occurrence. A private transition opens the capacity picker with Skip. A mixed group lists only current eligible members. A stale or cancelled group returns to Today without writing a record. Selecting a member rechecks eligibility.
