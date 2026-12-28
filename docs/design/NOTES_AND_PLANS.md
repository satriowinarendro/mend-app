# Notes and Plans · decisions Q151 to Q156

The approved three tabs and two Add actions are defined in [navigation](INFORMATION_ARCHITECTURE.md). The list structure, linking, explicit resurfacing, grouping and handling of open items are approved. Example copy and prototype checks remain subject to usability testing. Examples are synthetic.

## Notes · retrieve a detail without maintaining folders

[Finding a note among 500](Mend-Notes-Flow.png) · [Earlier list study](Mend-Notes.png)

- Put a small pinned section above recent entries. Show up to three pins with View all for additional pins. Display each note once. Group by month, newest first, with its date, optional tags and a two-line preview. A tap opens the full note. Return to the same list position.
- Search on-device across text and tags. Filter by date, tag, pinned or linked. Display a matching excerpt while searching. Support notes without titles. Manage pins, edits and archive in the note menu. Archive hides a note from ordinary browsing and search. Search or restore archived entries separately. No automatic deletion.
- Saving a note creates no plan. Plan from this note opens an editable draft with a source reference. Only a confirmed save adds to Plans. Link to existing plan lets the user select an existing item without creating another one. A linked plan can expose a discreet link to the note in its detail view. Keep the plan’s wording independently editable. Unlinking or archiving a note never changes the schedule. Hide archived previews and remove dangling links on deletion.
- Pinning changes the Notes list only. A separate Show on Today control is off by default. Only pinned notes explicitly enabled for Today may appear there. Unpinning, archiving or disabling the control stops resurfacing. The control never schedules an alert.
- Do not surface text in notifications or resurface difficult entries automatically. A tag may support an optional idea outside the journal. Never use it to select a writing question. Weekly practice counts use only quick journal answers or linked plan outcomes, shown separately. No sentiment inference, AI parsing, automatic reminders or assumptions from pinning.
- Test with 500 fictional notes, including a months-old preference. Find it from a remembered phrase and a date, then cancel plan creation. Check the original, list position and absence of new reminders.

## Plans · a day view and a compact next step

[Four simultaneous plans](Mend-Plans-Flow.png) · [Earlier day view](Mend-Plans.png)

- Plans defaults to today. Use date navigation and a separate Routines view to manage repeating items. Defer a calendar grid. Navigate dates. Group open items by due time, then Anytime for dated plans with no hour. Keep undated items in Later, independent of the daily queue. Collapse completed items under Done. Show earlier unresolved entries under Still open. Never infer a miss. A skipped optional routine does not create a backlog.
- Today shows the next open time group and one later preview. View day opens the same date in Plans. Day total includes completed items, so five total can mean two at 7 pm, one at 8.30 pm, one anytime and one completed. Keep an earlier unresolved promise visible as a compact review link. With no timed plan, surface an eligible anytime action or the regular daily suggestion. No extra work when the list is clear.
- At the same time show both actions, promises first, then stable creation order. Show two inline and a count for any others. Tap for the entire group. On creation, warn gently if the time is occupied. Allow both or choose another time. Never automatically change a due time.
- Every occurrence has its own outcome, reminder and edit actions. For recurring plans offer this occurrence or this and future occurrences. Preserve history. Capacity entries stay in the journal and leave plans and suggestions unchanged. During a contact pause, keep a neutral plan list and suppress contact nudges.
- Combine permitted alerts set for the same local delivery instant into one generic notification. Group by reminder time, not due time. Plans due at 7 pm may have different alert times. Opening a grouped notification reveals only current eligible items after unlock. Snoozing or completing one must preserve the other. Reconcile the group after each change and honor permission and pause state. Android DND controls interruption. Mend has no quiet hours in v0.1.
- An ordinary recurring habit rolls forward without a backlog. A one-time action stays open until completed, moved or dismissed. A promise stays visibly unresolved until the user explicitly addresses it. Promise handling takes precedence for a repeating promise. Preserve the original occurrence when addressing it.
- [Daily journal](DAILY_JOURNAL.md) is an anytime entry under Notes. Guidance can be requested without affecting plan status.

For the first real reminder slice, use the existing plan reminder controls for a one-time timed reminder. Ask for exact access only after explicit activation and notification permission separately when needed. Return from Android Settings to the same flow. Keep the saved plan and requested time if access is unavailable, with an inactive status and deliberate retry. No new app screen or layout is approved by this decision. See [delivery rules](../architecture/NOTIFICATIONS.md).

### Due-relative plan alerts

Use the existing plan editor and detail flow for one optional local alert per timed, one-time plan. New plans start with no alert. Offer an alert at the due time, presets before it and a Custom amount in minutes, hours, days or weeks. Require a date and time before choosing a relative alert. Show the resolved alert time so the user can review it before saving.

An offset is elapsed time before the deadline. Editing the deadline moves a relative alert by the same amount, including across a clock change. The alert never changes the deadline or records an outcome. Existing absolute reminders keep their saved clock time when the due time changes. Moving the plan to another date follows the existing rule of using that date at the saved reminder time. Keep the existing permission, pause, inactive and retry behavior. This change adds no screen or notification at the deadline unless the chosen alert itself is at the due time.

## Prototype checks

Use the five-item example. Complete the lunch-prep item, verify the appointment stays visible, then snooze its alert and verify the original deadline. Repeat with four simultaneous items, denied notifications, a contact pause and a recurring promise. Check that Today and the day view agree after each action.
