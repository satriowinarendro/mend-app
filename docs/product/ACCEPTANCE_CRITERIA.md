# Acceptance scenarios

Run on an offline release candidate using synthetic records. Each row is a test, not a claim of completion.

| ID | Given and when | Expected result |
|---|---|---|
| F01 | Skip all optional fields and decline alerts | Today offers a next action with no permission loop |
| F02 | Promote a fourth practice with three active | Ask which active practice to move to saved, retain enabled habits |
| F03 | A situational cue never occurs | No scheduled failure or invented miss |
| F04 | Open Today across local time windows, on weekdays and weekends | Use one automatic schedule. Capacity stays first, then the due or near plan and eligible practice. Keep explicit deadlines unchanged. Rest today is controlled from Pause reminders. |
| F05 | Change Enough to Low with a due promise | Keep the reminder and original due item unchanged. Show both moments in the journal |
| F05b | Request space with a contact reminder pending | Suppress contact nudge, keep neutral record, show private support |
| F06 | Start converting a care note and cancel | Original note remains alone |
| F07 | Snooze, then mark the promise kept | Deadline remains unchanged and pending alert disappears |
| F08 | Double-tap save on a positive moment | Exactly one record survives a restart |
| F09 | Skip reflection after a difficult moment | Moment remains, no invented outcome |
| F10 | One capacity entry and six blank days | No practice evidence or personalized pattern |
| F11 | Receive stale notification after editing | No stale write or exposed note |
| F12 | Cancel export, then try malformed JSON and cancel a valid preview | Existing data, lock and schedules remain usable |
| F12b | Confirm delete all, relaunch and tap old alert | Clean setup, no readable records or active alerts, independent exports untouched |

### F10b · Deferred future candidate

After personal daily use, revisit whether a timing suggestion would help. If implemented later, declining a proposed timing change must leave existing settings and alert times intact. Accepting must require a preview and explicit save. This case is excluded from the v0.1 release gate. Manual plan edits remain available.

### F12 · Personal JSON transfer

- Warn before export. Cancel writes nothing. A completed file is human-readable. It includes archived records and excludes keys, OS identifiers and credentials. Delete all leaves this independent copy intact.
- Import an edited but well-formed file. Show a trust warning and counts without claiming authenticity. Changing the file after preview cannot change the staged data. Invalid input and cancellation preserve the current store.
- Confirm replacement using a second device. Keep its lock, preserve stricter pauses and require review before enabling imported reminders. Test provider refusal, interruption, accidental empty replacement and leftover cache files.

For an explicitly timed one-time plan reminder, verify contextual exact access and separate notification permission. Denial, revocation, pause, cancellation and expiry leave the plan and due time intact. No silent inexact fallback or permission request at launch. See [device checks](../development/NOTIFICATION_TESTS.md#first-feasibility-check).

## Approved navigation checks

- Q146. Three tabs only. Weekly review is accessible from Today. Reach Help from any tab.
- Q147. Create a repeating promise and a one-time follow-up from the same Plans editor. Snoozing changes neither due time nor recurrence.
- Q148. Save a preference, a tagged feeling and an untagged experience. All three are retrievable from Notes.
- Q149 revised. No prompt is required. If a quick response is offered, it can be completed without typing in under ten seconds.
- Q150. Without a tutorial, the person can decide which of two Add actions to use. They can finish without choosing advanced options.

## Notes and Plans checks

- Q151. Search for an old untagged note, open it and return to the same position. Verify that only three of four pins are shown initially.
- Q152. Link a note to an existing plan without duplicating it. Unlinking leaves its time intact.
- Q153. Pin a note. It stays inside Notes until Show on Today is explicitly enabled. Disable it and confirm the note stops appearing on Today.
- Q154. Open Plans on the current day. Navigate dates and edit a repeating routine without changing past results.
- Q155. Two plans have the same due time and reminder time. Show both, promise first, and a single discreet alert. Change one reminder and verify the other remains unchanged.
- Q156. After midnight an optional routine rolls forward, an unresolved one-time action remains open and a promise stays visible. No missing log is automatically classified as a miss.

## Anytime journal checks

- Q157. Answer while a promise is outstanding. Verify that no plan status, deadline, recurrence or plan reminder changes.
- Q158. Change free text while holding structured inputs fixed. Selection stays the same. A missing energy report must never imply low energy.
- Q159 revised. A proactive prompt is optional and limited to one per day. The journal remains available throughout the day. A user can reopen it repeatedly and ask for guidance at will.
- Q160. Test an evening with the positive question and an outstanding promise. Both remain available. A neutral response is accepted without another prompt.

- Open and close a blank page. No empty entry appears. Save ordinary notes on the same date and verify none is overwritten.
- Start a journal in Today, return via Notes, then follow a reminder. All three resolve one identity. First writes from simultaneous routes must not lose either draft.
- Start free writing, preview and cancel a prompt, then append one. Verify the original paragraph remains unchanged. Removing the question keeps the answer.
- Cross midnight while editing. The open draft keeps its date. Opening the next day starts a separate blank page. Verify both entries after JSON export and restore.
- Simulate a failed save. No false Saved status, no invisible draft loss. Retry does not create a second note.

## Journal guidance checks

- Q161. Today and Notes → Journal resolve to the same date and editor.
- Q162. Insert a single question and a four-question template. Earlier text survives. No response is compulsory.
- Q163. A quick answer is part of the same note and can be corrected. No duplicate plan or note is created.
- Q164. Return after several hours, read, then write. Only writing inserts a time marker. Edit and remove it without losing content.
- Q165. Reopen the editor. It offers at most one proactive prompt for that date. Voluntary additional requests are unlimited. Neither changing practice nor editing free text triggers extra prompts.

## Practices and weekly review checks

- Q172 updated by Q201. The main Today card and compact row both open My practices. Back returns to Today.
- Q173. Two upcoming plans take priority over an optional practice. Respect ordering, pauses and neutral presentation during a contact pause.
- Q174. Save, edit and remove a quick answer. Existing writing remains intact. No plan or second note appears.
- Q175. Reconcile seven dates with four before, one after, one not applicable and one missing. Open a source, correct it and confirm the new summary. Keep plans separate.
- Q176. Two populated weeks never produce an automatic comparison, percentage, streak or score.
- Q177. Save a voluntary assessment with no daily data. No daily entries or plan outcomes appear. A user can skip it.
- Q178. Ignore weekly review for a month. No forced review, overdue item or catch-up request appears.
- Safety and migration. Restore a backup without review data, then one with a revised answer. Check no text is analyzed or surfaced when locked. Delete all clears local observations and optional assessments.

## Practice model · Q196 to Q203

- Q196. After closing the phone, a person can describe a useful action for the sample invitation. Do not require a live conversation or a partner response.
- Q197. Distinguish starting a behavior, scheduling an action and keeping a note. The global Add menu still offers exactly two actions.
- Q198. Browse all candidate practices without selecting an internal area. Matching two preferences does not duplicate a practice.
- Q199. Skip every personalization step, browse from any question, go back, and choose the invitation situation. Suggestions can only use explicit inputs. Nothing activates on preview.
- Q200. Start one, add two, then attempt a fourth. Ask which to save before committing. Cancellation preserves rank. Existing promises, reminders and source logs remain unchanged. No extra daily prompts.
- Q201. Open My practices from Today with and without a near-due time group. Repeat while contact is paused. Check the neutral route, no sensitive suggestion, and the full due list.
- Q202. Start a prefilled practice with zero typing. Edit an optional reason and clear it. Verify privacy when locked and no changes to scheduled plans.
- Q203. Run offline for a week with one practice, no permissions, no review, no entries and no plans. No failure states, missing-data warnings or invented outcomes.

## Q208 · Catalog practices only

- Browse, start and change a practice. No route, including a journal shortcut, creates a custom practice or custom check-in.
- Change a private motivation or cue. The practice identity, question definition and existing weekly evidence remain intact.
- Verify free-form notes, custom one-time and repeating plans remain available. None creates a new practice.

## Discovery and journal checks

- Q204. Skip to Today, create a plan and write a journal before selecting a practice.
- Q205. Reopen offline and edit or clear practice preferences. Verify backup, restore and deletion. Existing practices and records stay independent.
- Q206. With three eligible matches preview one recommendation and two alternatives. Suppress unsafe content before ranking.
- Q207. Find a practice through search and two different groups. Verify one identity, selection and source history.
- Q209. Only voluntary weekly review can prompt switching. Dismiss, keep, view details and switch with deliberate confirmation. Direct edits remain available outside review.
- Q210. For every practice verify all answer options, no occasion where offered, skip, edit and removal. Type a paragraph, answer two different questions with prose in between, edit the first and remove the second. Verify the words and original order survive. Check one counted date for the first practice, none for the second and no change to plans.
- Q210. Test free writing alone and open-ended prompt answers. No structured observation is created. Ask repeatedly for prompts after dismissing the daily suggestion. Closing and reopening the app adds no second proactive prompt. Check mixed entries after restore, with reminders disabled and with a contact pause.

## Q211 to Q217

- Q211. Save mixed after two different decisions. Reopen and correct it. Verify one distinct date for that practice and unchanged prose.
- Q212. Open a question outside all three active practices. Verify that the answer is independently visible in history and no slots, prompts or schedules change.
- Q213. Preview and cancel each template, then insert and answer any subset between existing paragraphs. Confirm no new practice evidence.
- Q214. Create a plan and cancel. Repeat and save once. Browse practices and return. Verify the same note and no automatic activation, payload copying or reminder.
- Q215. Save a practice and return several weeks later. Verify a single timeline, no inferred results during gaps and no change to linked plans.
- Q216. Open an earlier week, including its self-assessment and original answers, after JSON restore. Confirm absence of automatic scoring and expiration.
- Q217. Correct a December answer in March, then remove it. Check the affected December summary, unchanged March observations, the other practice, earlier assessment, original date and prose. Repeat with a rejected write and verify the draft remains.

## Q219 and Q220

- Today's Writing first layout. At normal and enlarged text sizes, verify Back and Journal actions, the date and save status, both writing controls above the single editor, and My capacity below it. Check 48 dp targets, wrapping, action dismissal and cursor restoration. Fail a pending save before opening either destination and verify the draft remains in recovery. Return from each destination to the same date.

- Q219 B. In a populated note, test both direct actions and dismiss each. Preserve all writing and cursor state. A check-in from any group reaches the same question and existing dated answer. A non-active practice stays inactive. A manual request never resets the proactive limit.
- Q220. Browse by topic, search, clear an empty result, preview a template, choose Another, then add one question. Only the chosen question enters the journal. Weekly counts stay unchanged. Existing journal data and plan schedules survive catalog upgrades. No disclosure or extra permission is required.
- Selection fixture. With identical explicit preferences, time and previous question IDs, change the prose completely. The suggested question must be identical. With no selection use the neutral fallback. Check that a pause suppresses unsolicited prompts and keeps free writing available.

## Q228–235 · Reflection

- Q228. Skip, select two preferences, browse the same practice in both groups, then clear preferences. Confirm one practice ID and unchanged records.
- Q229. Change all six preferences with the same practice and rotation state. The writing preview stays the same. With preferences alone the first preview is neutral.
- Q230. Verify 28 stable prompt IDs and that inserting a question preserves surrounding writing. Old notes keep their exact text after upgrading.
- Q231. Check the 13/15 split. For all 42 main practices, test first preview and Another until exhausted. Never leak context-only questions. Exercise a manual topic and return to a new session. Check neutral fallback with no practice, repair.01 and explicit pause.
- Q232. Open and cancel each guided template. Test a difficult note, a recorded miss and a manual safety exit. No automatic difficult or mistake prompt, follow-up alert or explanation required. Never proactively offer space.03.
- Q233. Restore version 1 records, including a reminder answer for teamwork.01. Save a current completion answer on a different date. Keep labels, question versions and counts separate. Test corrections and removal. Confirm thanks.02 omits no_occasion while Skip remains available. Testing a single event where someone both paraphrased and asked a question should yield “I did both”.
- Q234. Write a cue and a first step. Confirm no plan, reminder or practice starts. Creating a plan and cancelling the draft leaves writing intact.
- Q235. Two before, one mixed, one no occasion and three unanswered dates yield four saved dates. One linked plan stays separate. Replacing an answer and deleting an answer each refresh the original week only. No grading, automatic comparison or claim about a partner appears.

## Capacity and reminders

- Q244. Start a fresh day. No default selection. Test all four levels with and without a practice.
- Q245. Save once, retry the same write and verify one event with its original local day. Undo restores the previous state.
- Q246. Enter Enough, Low, Low and Drained on the same date. Edit and remove individual events. Preserve independent prose. Verify one date in Notes and a blank next day.
- Q247. Try writing, skipping and cancelling for each level. Existing writing and practice answers survive every path.
- Q248. Start with no schedules. Add lunch and after work. Change time, disable, deny permission, test unlock, skip and delete. No data on the lock screen. No inferred entry.
- Q249. Compare My week before and after capacity-only entries. Add one practice answer and edit it twice. The date counts once.
- Q250. Compare card and compact cue across all levels with zero, one and several due plans. Test personalized text and pinned notes.
- Q251. Hold clock and explicit inputs fixed. Compare discovery, prompt IDs, practice selection, deadlines, pending notifications and linked plan status before and after each entry.
- Q252. Verify shared decisions have no reduced obligation. A smaller example stays in details and cannot change a promise or record completion.
- Q253. Contact pause allows only the private transition and other eligible private alerts. Pause all suppresses all alerts. A capacity tap cannot apply or lift either pause. Verify manual journal access throughout.

## Daily chart and saved dates

- Q254. No capacity events today leaves Log now. A past date with prose only has no chart or empty chart frame.
- Q255. One dot aligns with each possible level in turn. Confirm the exact label and time. Add another and undo. Preserve writing.
- Q256. Equal timestamps and consecutive minutes give distinct targets in stable order. No inferred value appears between observations.
- Q257. Test 1, 2, 4, 5, 7 and 20 entries. Verify list parity, horizontal access, focus order and accessible names. Correct just one entry.
- Q258. Compare reminders, recommendations and practice counts before and after browsing or editing the plot. Verify no capacity average or score.
- Q259. From Notes and My week open the same date. Confirm the same stored prose, moments, questions and answers.
- Q260. Open history without keyboard or writing actions. Inspect and dismiss a point without a write.
- Q261. Change one past answer in Edit, then Done. Preserve previous prose, other dates and the timestamp. Verify that only the relevant practice summary changes.
- Q262. Traverse Dec 21 → Dec 20 → Dec 17 → Dec 15 and back. Include the capacity-only day. Skip Dec 19 and 18. Check the first and last controls, Back and a date emptied by removal.

## Capacity picker · visual regression

- F05 / Q244. Verify all four names are visible in order, with a distinct fill level for each and a minimum 48 dp tap area. Test zoom, large type, high contrast, focus and reduced motion.
- Q245 / Q246. Tap the same tile twice. Undo the second save. Check only the surviving entry. Change it from the correction sheet, where the selected tile has a check.
- Q248 / Q253. Open from a transition, skip, then open from Log now and choose a level. Verify no changes to explicit pauses or due plans. Check that both due rows and the practice cue remain visible in the compact After work example.

## F11 category titles

For each delivery instant, choose the title from the members actually claimed after eligibility checks. Use “Practice check-in” for daily practice only, “Capacity check-in” for transitions only, and “Mend reminder” for plans, mixed groups or unknown categories. Always use “Ready when you are.” as the body. Keep one private notification per instant and validate destinations after unlock. An upgraded alarm may use the generic title until the app reconciles its future slot. Existing posted alerts remain unchanged. See N19 and N20 in [notification tests](../development/NOTIFICATION_TESTS.md).
