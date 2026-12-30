# Capacity in the daily journal

Approved decisions Q244 to Q253 · 21 December 2026

When work ends, someone might want a few seconds to notice how much energy they have. A tap is enough. They can put the phone away immediately. If a decision comes up later, the same reminder is still there.

## What the person sees

| Decision | Experience |
|---|---|
| Q244 | Today asks about **My capacity**. Offer Plenty, Enough, Low and Drained with no starting selection. This is a self-report of available energy. A feeling, safety concern or willingness to talk is a separate matter. |
| Q245 | A tap saves the local date and time in the same daily journal as writing and practice answers. Show the latest moment with its time and offer Undo. |
| Q246 | Add another moment whenever useful, including the same level twice. Show them in time order. Tap an existing moment to correct or remove just that one. |
| Q247 | Offer **Add a thought** after every level. Save it as editable journal prose. Skipping leaves the capacity entry intact. No required follow-up question. |
| Q248 | Settings → Capacity reminders lets someone choose a label, local time and repeat days for each optional reminder. Start with none. |
| Q249 | Keep these moments in the journal. Show the [single-day chart](DAILY_JOURNAL.md) per Q254 to Q258. Defer multi-day charts, trends, correlations and weekly analysis. No targets or streaks. |
| Q250 | Show the same concise reminder on the main card and in the compact row below plans. An explicit edit in practice details changes both. |
| Q251 | Capacity never adjusts eligibility, timing, wording, plan order, deadlines, visibility of pinned notes, permission, recommendations, discovery, prompts or reporting. |
| Q252 | Practice details can offer a genuinely smaller action where suitable. Preserve honesty, consent, boundaries and commitments. Never award credit automatically. |
| Q253 | Keep Pause reminders separate. Only an explicit pause or existing safety or scheduling rule can suppress an otherwise eligible reminder. Logging any level leaves an existing pause in force. |

## Walk through the example

Open [the clickable prototype](Mend-Prototype.html) and choose After work. The demo uses example dates and times and resets on refresh.

| Time | Action | What stays visible |
|---|---|---|
| 8.20 am | Enough, already recorded | One journal day |
| 12.30 pm | Low, already recorded | The morning entry |
| 6.05 pm | Tap Drained. Optionally add “Work is still on my mind.” | Both 6.30 pm plans, plus “Affects us both? Check with my partner before I say yes.” |
| Later | Open Today’s journal from Today or Notes. Tap a time to edit it or Log now for another moment. | All earlier moments, prose and any separate practice answer |
| Review | Open My week | The only practice evidence is the explicit answer for that date. Linked plans retain their own outcomes. |

On a small screen keep the journal writing area easy to reach. Use compact time labels, with accessible names for level and time. For many entries keep all columns available with sideways scrolling and View list. Earlier dates allow corrections. Log now always targets today. A day containing only capacity is a valid journal day and appears once in Notes. A day with no remaining content disappears from the list.

## Reminder behavior

After the person enables a transition, request local notification permission if needed. Declining does not block logging. A generic alert opens a private picker after unlock. Opening, ignoring, skipping or dismissing an alert creates no record. The user can disable, edit or delete one schedule without affecting saved entries. Pause all applies. Android DND controls interruption. Mend has no quiet hours in v0.1. Pause contact still permits a private transition. Do not infer that an alert or an entry indicates readiness for contact.

## Content review

Use the catalog field `todayReminder` as the default. A holding phrase such as “Let me check” buys time. The shared decision stays open until the partner has a chance to weigh in. There is no reduced version of this obligation. For undistracted time, one phone-free minute can be a smaller step when both welcome it and no longer period has been agreed. Show an optional `smallerAction` only within the details of a relevant practice. This is an editorial example, separate from the check-in answer.

The design uses the existing tabs and a private local journal. It introduces no new module, partner access, background tracking or analysis of writing. See [data rules](../architecture/DATABASE.md), [local notifications](../architecture/NOTIFICATIONS.md), [flows](../diagrams/End-to-end.md) and [acceptance checks](../product/ACCEPTANCE_CRITERIA.md).

## Earlier prototype review

Reviewed the After work layout at compact size. Both due plans and the complete decision reminder fit above the journal link. The current chart replaces the earlier group of time pills. A simulated noon reminder saved a noon entry between the example morning and afternoon entries. Tested skipping, Undo, optional writing, denial of notification permission, the generic lock-screen preview and opening earlier weeks.

In automated prototype checks, all 42 practices were exercised against the seven scenarios and five successive entries per combination. The displayed practice cue, pinned item, suggested writing question, plans, history and weekly results remained stable. All 42 versioned question definitions were unchanged.

Further validation requires real users and an Android implementation. In particular, check whether people understand capacity without explanation, recognize that repeated taps add separate entries and can locate the reminder settings. The demo does not test notification delivery, encrypted storage, OS lifecycle, migration or accessibility on a device.

## Approved picker styling

See the [picker example](Mend-Capacity-Picker.png) and [component states](DESIGN_SYSTEM.md). Today, the journal’s Log now sheet, transition reminders and corrections share the same icons and order. Q244 to Q262 retain their existing behavior.

Today’s My capacity section opens the same capacity scheduler through Set a capacity reminder or Manage capacity reminders. Finish setup also offers access to this scheduler. The schedules remain private and optional.
