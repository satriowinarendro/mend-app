# Functional behavior

| ID | Owner | Contract |
|---|---|---|
| F01 | Setup | Allow direct browsing or skippable preference and situation questions with local suggestions. Optional label and lock. No disclosure required. Ask notification permission when enabling a reminder. |
| F02 | Today · My practices | One main practice, up to two additional, unlimited saved. Fourteen internal categories. Catalog choices only in the MVP (Q208). Offer prefilled behavior, reason, cue, response and concise reminder without a required form. Switching preserves routines and records. |
| F03 | Plans · routines | Select a template or define a personal action. Include cue, ordinary action and day type. Support scheduled, situational and recorded-event cues. Recommend three active daily habits, warn above five and allow override. |
| F04 | Today | Use automatic local morning, lunch, after-work and evening windows. Show capacity and its controls first. Give a due or near timed plan the hero slot, with the eligible practice below. Otherwise give the practice the hero slot. Keep My practices, reminders, reflection and the full day accessible. Rest today is in Pause reminders. |
| F05 | Capacity · Today and daily journal | Plenty, Enough, Low, Drained. Save multiple timestamped moments with optional writing. Transition reminders are opt-in. Separate pauses. See [Q244 to Q253](../design/CAPACITY.md). |
| F06 | Notes | Search details, personal experiences, feelings and preferences in one place. Tags are optional. Let the user start an editable plan from a note. Require confirmation before saving the new object. |
| F07 | Plans | One form covers one-time actions, habits, promises and follow-ups. Recurrence, reminder and promise status are independent.  Create, view, reschedule, mark kept or missed, or cancel. A reminder has a separate time. Completed or cancelled items stop pending alerts. A new follow-up never rewrites the earlier outcome. |
| F08 | Capture | Open + from each main tab. Offer only Plan something and Save a note. Optional attributes belong in the chosen editor. One quick marker may be enough. Return to the originating tab. |
| F09 | Daily journal | Anytime reflection in one dated note shared by Today and Notes. Free-form by default. Optional individual prompts, two-to-four-question templates, one-tap answers and removable timestamps. At most one unsolicited practice question across all practices per day, with unlimited user-requested prompts. Return without losing text. Keep plan status separate. |
| F10 | Today · Review my week | On demand, rolling seven-day view. Show dated journal answers and linked plan outcomes separately with source access. Optional self-assessment with or without logs. No automatic comparisons between weeks. Up to two observations and one optional adjustment. Manual plan edits need a deliberate save. Timing suggestions (F10b) are deferred until after personal use. |
| F11 | Prompts | Local only. Enable deliberately, edit times, snooze and cancel. Explicitly timed plan reminders use exact alarm access without silent fallback. Respect Android DND and explicit pauses. No Mend quiet hours in v0.1. Use fixed category titles and protect private content even on an unlocked notification shade. |
| F12 | Controls | Local lock, discreet previews, manual backup, restore with preview, simple delete all, visible Help and Pause reminders. No granular bulk deletion wizard. |

## Q204 to Q210

F01 and F02 use [skippable discovery and editable preferences](../design/PRACTICES.md). F09 always accepts free writing. Every practice includes [an optional check-in](../content/CHECK_INS.md). Allow unlimited requested questions and at most one proactive question per local day in total. F10 may suggest a practice switch only within a voluntary weekly review.

## Q211 to Q217

[Journal and history contract](../design/PRACTICE_HISTORY.md) governs F09 and F10. Allow one answer per practice per local date, including mixed outcomes, unlimited user-requested questions, five optional templates, two deliberate next actions, history by practice, no automatic expiration and source corrections. F07 still requires explicit save. Free writing is independent.

## Q219 B and Q220

F09 exposes Quick check-in separately from Help me write. Individual open-ended writing questions can be browsed by topic. See [selection rules and suggested copy](../design/JOURNAL_MENUS.md). Only explicit check-in answers update practice counts.

Today's editable journal uses the approved [Writing first layout](../design/DAILY_JOURNAL.md#todays-journal--approved-writing-first-layout). Journal actions contains Create a plan and Find a practice, with pending writing saved before either destination opens.

## Q228–235 · Approved reflection behavior

[Decision record](../design/REFLECTION.md) governs journal selection, private writing, template access, versioned answers and descriptive reporting. Discovery preferences apply only to practice discovery. Keep all capabilities local and available offline.

## Daily chart and past entries

F05, F06 and F09 follow [Q254 to Q262](../design/DAILY_JOURNAL.md). Use one journal per local date, chronological capacity dots and explicit editing of past entries. Daily chart layout has no effect on reminder or reporting rules.
