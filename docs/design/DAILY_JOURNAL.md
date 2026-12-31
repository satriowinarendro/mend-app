# Daily journal

[Free writing and two optional check-ins](Mend-Open-Journal.png) · [Morning and evening mockups](Mend-Daily-Journal.png) · [All 42 questions](../content/CHECK_INS.md)

## Product change

Reflection is available all day. A date has at most one journal note. Opening it repeatedly retrieves the same editable content, whether the user comes from Today, Notes or an optional reminder. Free writing is the default. A person can write several times without completing a reflection or selecting a template. Ordinary notes stay independent.

## Confirmed decisions · Q161 to Q165

- Daily Journal is always accessible from Today and the Journal filter in Notes. One dated note is shared by all routes.
- Guidance includes individual prompts, guided templates of two to four questions, and optional one-tap answers. Preview before insertion. Allow editing, skipping and removal. A quick answer is saved inside the journal.
- When the user comes back after several hours, add a subtle editable, removable time marker when they resume writing. Opening for reading should leave the note untouched. The exact inactivity threshold remains a prototype choice.
- One unobtrusive personalized prompt is available per day, subject to the [Q228–235 limits](REFLECTION.md). It never blocks the editor. The user may request additional prompts without a limit. Do not interpret prose.

## Proposed MVP interaction

1. Open Today → Today’s journal. Notes → Journal opens the same date by default and lets the user select a saved date. Use the existing Notes collection, with a Journal filter. Keep the two Add actions unchanged. Save a note still creates a regular note.
2. Show a blank editor on the first visit. Opening or leaving without writing creates nothing. Save locally on first content, autosave edits, show saving and saved states, and flush pending edits before leaving. On failure retain the draft and offer Retry. Back leaves today's editor. Done returns an edited earlier entry to reading. Neither seals the day.
3. When returning, show existing text and let the user edit anywhere or continue at the end. Never ask them to choose between replacing and appending existing writing. A reminder is an optional shortcut. Dismissing it has no effect on the journal.
4. Quick check-in opens practice questions. The full and compact Today practice cards open this same picker for the current local date. An eligible daily reminder opens the same picker after unlock. A stale reminder returns to Today without saving an answer. Help me write offers a question, topic browsing and guided templates. See [journal menus](JOURNAL_MENUS.md). Preview the question before choosing. Picking a writing prompt appends an editable question below existing writing. Dismissing the picker has no effect. Removing a writing prompt preserves the user’s prose. Structured check-ins use the separate answer rules below. No template overwrites earlier text. Keep long text and controls reachable above the keyboard.
5. The earlier one-question limit applies to proactive suggestions only. Recommend one optional daily suggestion at most. Users can seek additional guidance deliberately. The example prompt picker is an on-demand alternative to a forced question. An optional one-tap answer can belong to the same journal entry. It never creates a separate reflection note.

## Optional guidance

See [the approved rules](REFLECTION.md). Free writing opens first. Help me write previews one relevant question or a neutral starter. Users can browse or explicitly request guided writing. No blank editor implies a mood or event. Keep all writing off lock screens.

## Day boundary defaults for review

Use the current local calendar date on open. Keep an active editor bound to its displayed date across midnight or travel. On a fresh open after midnight, show the new date. Previous entries remain accessible and editable by date in Notes. A stale reminder returns to Today. No forced catch-up or empty dates in the list. Show only the date and saved state on Today by default. Archiving a journal preserves its identity. Offer restoration before writing to the same archived date.

## Practice check-ins and My week · approved Q210

Use one shared quick-answer screen and one weekly summary rule. Every catalog practice has a predefined question and options. The person can always skip. The proactive limit remains one per day across all practices. The wording is a draft. No practice, answer, prompt or reminder is required to start, continue, save or reopen a journal. Never replace free writing with a questionnaire or present a completion target.

### Mixed writing and questions

- Write into the dated note immediately, including before, between and after answers. The suggestion can be dismissed. It never takes focus from writing.
- Quick check-in and Help me write stay available after any number of questions. Each choice is deliberate. Reopening the picker, changing practice or answering a second question never produces another proactive prompt.
- Different practice answers can coexist in the same entry. A saved answer can be changed or removed without affecting another answer or the surrounding text. Use the existing answer when revisiting the same practice and day. Offer “It varied today” on repeatable situations and free writing for additional moments. Preserve free writing even if every check-in is removed.
- My week only counts explicit structured answers and separately linked plan outcomes. Never interpret prose, including typed replies to prompts. For the mockup, count one date for decisions.01 and one for listen.01 in their separate summaries. Free writing alone is a complete journal entry with no practice answer.


Example for “Check in before I say yes”. Ask “For a plan you agreed to that affected you both, when did you first discuss it with your partner?” Offer “Before I agreed”, “After I agreed”, “We haven’t discussed it”, “It varied today” and “This didn’t come up”. Save the chosen answer with the question inside the daily journal. This describes the day even when several decisions occurred. Never infer a count of decisions.

Store the practice ID, question version, stable answer key and the original display wording. My week groups by practice and compatible question version, counting the latest explicit answer per local date. A correction replaces its earlier answer and a removal clears its contribution. Separate no occasion from unknown. Keep linked plan outcomes separate. Only the approved source rules in [weekly review](FOCUS_PROGRESS.md) count. Avoid a different report implementation per practice.

## Approved Q211 to Q217

[Different outcomes and reflection](Mend-Mixed-Day.png) · [Prior entries](Mend-Earlier-Entries.png)

One structured answer per local date and practice. A second visit offers Edit. Mixed results are one explicit category, never averaged, split into two occasions or classified as a miss. Writing has no such limit. On a past date the proposed mixed label is “It varied that day”, with the same stored key. Original answers retain their original wording.

Open Quick check-in to review a practice. Help me write opens the separate writing flow. Show the main practice, Also practicing, and Browse all for any catalog question. Answering outside the active set leaves practice slots, plans and reminders untouched. No limit on user requests. Preserve safety filters on unsolicited prompts. The daily suggestion remains optional.

| Guided template | Optional writing prompts |
|---|---|
| A good moment | What happened? What made it feel good? What would I like to remember? |
| A difficult moment | What part of this moment do I want to write about? What did I notice in myself? What would help me feel safe or supported right now? |
| A mistake I made | What did I do or leave undone? What impact could I see? What did the other person tell me, if anything? What is one step I can take to put things right? |
| Something I appreciate | What did I notice someone do? What did that take on their part? Why did it matter to me? |
| Something I want to change | What do I want to do differently? What could remind me in the moment? When that happens, what will I do first? |

Preview before inserting any [template](../content/JOURNAL_TEMPLATES.json). Keep the original text and reading position on cancel. Prompt text can be removed independently. No answer is mandatory or analyzed. Deleting a structured response affects only that response. Typed text under it belongs to the journal.

Create a plan opens a draft for deliberate editing and confirmation. Find a practice opens the catalog. Save the writing first and return to the same date and position. No automatic copying of private text, practice activation, alert or plan. The two contextual links do not expand the global Add menu.

Open past notes via Notes → Journal or History → practice → week → See days. Edits are bound to that original date. Review [history and acceptance cases](PRACTICE_HISTORY.md).

## Timed moments

Follow [Q244 to Q253](CAPACITY.md). Include capacity-only dates in the same journal list. A capacity tap can originate on Today, from Log now or from a private reminder. Keep free writing open without requiring a tap. Quick check-in remains dedicated to practice answers.

## Daily capacity chart and journal history

Q254 to Q262 · 21 December 2026. The handoff uses the same chart for one or many entries. [See both states](Mend-Journal-Dots.png).

| Decision | Behavior |
|---|---|
| Q254 | Only a day with at least one recorded moment shows a plot. With none today, keep Log now. With none on a past date, hide My capacity. |
| Q255 revised | A single observation uses the same four labeled rows as a populated day. Center one dot and print the exact time and level below it. Use a compact row height. A second log adds a column. Undo returns to one dot. |
| Q256 | Order columns chronologically with equal spacing. They show sequence. The timestamps show elapsed time. Keep adjacent minutes and identical times separately addressable. Never draw connecting lines. |
| Q257 | Tap any point or its column to inspect it. View list presents every time and level in order. Allow sideways scrolling for a crowded day, opening at the newest entries. Keep level labels fixed. Each point has a spoken time, level and position. |
| Q258 | No inferred values, scores, causal claims, averages, color grading or weekly capacity reports. Keep all four rows in the order Plenty, Enough, Low, Drained, even when only one level occurs. |
| Q259 | Use the same dated journal and chart via Today, Notes and weekly history. The chart is inside the journal only. |
| Q260 | Open earlier dates in reading mode. Show saved prose, inserted prompts, questions and answers. Hide the keyboard, writing actions and Log now. Inspect a moment without changing it. |
| Q261 | Edit unlocks writing, prompts and practice check-ins for the displayed date. Edit this moment explicitly opens the correction controls. Autosave to the original day. Done returns to reading. Opening today goes straight to writing. Only today can log a new capacity event. |
| Q262 | Previous and Next move through dates with saved material, including capacity-only and answer-only entries. Skip empty dates. Disable unavailable directions. Back returns to the screen that opened the journal. A direct calendar date from My week may still be empty. |

## Today's journal · approved Writing first layout

F09 and Q219–220 retain the two optional writing controls. For today's editable entry, place Back and Journal actions in the top bar. Show the date and quiet save status near the heading. Put Quick check-in and Help me write together above the writing surface. Stack them when space or text scaling requires it. Keep these tools in the scrolling content. Show saved practice check-ins quietly within the ordered writing, with their question, answer and Edit available.

Under Q254–262, place My capacity after today's writing. Retain the existing plot, exact times and levels, inspection, correction, View list and Log now. With no events, show Log now without a plot. Earlier entries retain their reading, Edit and Done behavior and their original chart placement. Archived entries still require restoration.

Journal actions offers Create a plan and Find a practice. Flush pending writing before opening either destination. On failure retain the draft and use the existing recovery controls. Dismissal preserves writing and selection. Returning retains the displayed date and position where the platform permits. The plan draft receives no journal prose. The global Add menu remains unchanged.

Keep the dot label and tap target readable at large text settings. Let crowded columns scroll instead of shrinking targets. Preserve all original timestamps and event IDs. Never use chart position as an event identity. A capacity correction leaves prose and practice answers unchanged. Editing an answer updates the corresponding practice week.

### Try the Journal scenario

In [the prototype](Mend-Prototype.html), Dec 21 starts with one Enough entry. Add a second with Log now and try Undo. Previous opens Dec 20. Compare the separate observations at 6.05 pm and 6.06 pm. The next older date is Dec 17, which has seven capacity entries and no writing. Dec 15 has writing alone. Use Next to return. All sample dates and content are fictional.
