# Practices · decisions Q196 to Q210

Approved structure, 21 December 2026. Exact copy, ranking details and card layouts remain prototype choices.

| Decision | Requirement |
|---|---|
| Q196 | Support remembering what matters, doing something differently in real life, and learning from everyday experiences. A person can close the phone before the interaction. |
| Q197 | A practice is a behavior to work on. A plan is an action to remember. A note is something to keep or reflect on. A repeating plan covers a habit, a promise is a plan property, and the daily journal is one dated note. |
| Q198 | Fourteen internal content areas organize recommendations. No area picker, ranking or progress by category. Offer an optional grouped practice catalog. |
| Q199 | Offer practice preferences, recognizable situations and relevant practice suggestions. Each step is optional. Allow direct browsing, skipping and going back. No scoring, diagnostic labels or required disclosure. |
| Q200 | Practicing now holds the main practice. Also practicing holds up to two others. Saved for later is unlimited. Starting a practice alone creates no plan, reminder, log or review requirement. |
| Q201 | Today opens My practices directly. Plans handles the schedule and commitments. Notes handles saved material and the journal. The global Add menu keeps two actions. |
| Q202 | Pre-fill a behavior and optional personal reason, situation, planned response and concise reminder. Let a person start with one tap. No mandatory writing or question about why. |
| Q203 | One practice works offline with no plans, notifications, logging, review or other setup. Test whether someone can read and remember an action in under a minute during a normal day. This is a target, not a measured result. |

## Approved discovery and review decisions

| Decision | Requirement |
|---|---|
| Q204 | Skip setup directly to Today. Offer Find a practice and Browse all. Allow immediate use of Notes and Plans. |
| Q205 | Remember selected practice preferences locally. My practices → Personalize suggestions allows changes or clearing. Do not assign or remove active practices when preferences change. |
| Q206 | Offer one suggested practice and two distinct alternatives when available, with direct browsing. Never invent filler when safety filters limit choices. |
| Q207 | Search or browse across Rebuild trust, Feel more connected, Communicate better, Become more consistent, Be a better teammate and Strengthen our relationship. Each practice has one identity and one history across categories. |
| Q208 | Use the bundled practice catalog only. |
| Q209 | Only suggest changing practices inside a voluntary weekly review. Offer Keep practicing this, View practice or Try something different. Preview and confirm actual changes. Users can switch manually at any time. |
| Q210 | Every practice offers a predefined, optional journal question. One proactive suggestion per local day across all practices. Allow unlimited user-requested questions and unrestricted free writing. |

## Q208 · Catalog practices only for the MVP

Choose a bundled practice. Defer creating a practice from scratch, duplicating one as a custom behavior and defining custom check-ins or report rules. Find a practice in the journal opens the catalog. Personal plans, repeating routines and free writing remain available. The existing View or edit action concerns personal context such as a private reason or reminder cue. The catalog defines the behavior and any associated question and answer options. A change to personal context cannot rewrite previous answers.

See [Journal and My week](DAILY_JOURNAL.md) and [all optional questions](../content/CHECK_INS.md).

## First launch

The approved [onboarding screens](Mend-Onboarding-Designs.png) open directly on Find a practice. Skip to Today is available on each step. Preferences and situations are optional, and Back preserves selections. Browse all practices and Import JSON backup are available on the first screen. Suggestions lead to practice details. Only Start this practice activates a practice and saves the selected preferences. After the first main practice is saved, Finish setup shows the main practice and offers up to two additional practices through the existing catalog and detail screens. The person can set a daily check-in reminder or capacity reminders there, or continue directly to Today. Skip to Today and backup import bypass Finish setup. Skipping to Today leaves the draft preferences unsaved. If no suggestions match, offer Browse all practices. Personalize suggestions remains available from My practices.

The setup steps use the native stack for system Back and safe-area insets around the header and scrollable content. The approved card layout uses labeled pressable controls with a selected accessibility state. The [required engineering guidance](../development/REQUIRED_SKILLS.md) informed the stack, safe-area, press feedback and theme choices. Installed Android checks remain pending.

## Proposed walkthrough

[Start](Mend-First-Steps.png) · [Choose a practice](Mend-First-Practice.png) · [Return on a busy day](Mend-My-Practices.png)

1. On Find a practice, choose Rebuild trust and Feel more connected. Select “I say yes to plans before checking how they affect us.” Offer “Check in before I say yes”, plus two alternatives and Browse all practices. Do not assign any practice until the person chooses it.
2. Start this practice saves the selection. On first setup, Finish setup offers optional additions before Today. Starting a practice after setup returns to the existing flow. “Affects us both? Check with my partner before I say yes.” Details explain how to keep the decision open. Deferring a reply alone does not complete the practice. See [Q250 to Q252](CAPACITY.md).
3. With no plans, show the practice and leave the remaining tools optional. On another day, if two plans are due at 6:30 pm, lead with that time group and show a compact My practices row beneath. Keep plans accessible in all modes. While paused, show a neutral management link without an unsolicited interaction suggestion.
4. Tap the main card or compact row to see the same My practices page. Open View or edit for details. Choose Change practice to browse. The populated illustration shows two additional choices the person made later. Never enroll anyone automatically in the two alternatives.
5. With no selection, offer Find a practice and Browse all on Today. Restore, Help, Plans, Notes and privacy controls stay available. A declined notification permission has no bearing on discovery or use.

## Draft discovery rules

Use [practice candidates](../content/PRACTICES.json) with explicit selections and local mappings. Example discovery keys are trust, connection, communication, consistency, teamwork and strengthen. One practice can match several. Deduplicate by stable ID. Gather relevant situations without reading a journal. An explicit situation takes precedence over a broad preference. For the sample invitation situation, prioritize decisions.01, then clarity.01 and reliable.02. Filter by safety before suggesting. Avoid claiming that Mend knows the cause of a problem.

Use the approved recommendation and catalog rules above. If several situations are chosen, offer the leading match for each of the first three distinct situations. If none are chosen, use broad preferences only or let the person browse. No choice automatically schedules contact. Avoid exposing a personal reason or a sensitive choice in notifications, recents or a locked state.

## What happened to the earlier questions?

| Earlier IDs | Status after the redesign |
|---|---|
| Q172 | Today → My practices replaces the old Plans → My focus route. |
| Q173–178 | Preserve plan priority, editable journal answers, sources, voluntary self-assessment and on-demand weekly review. No automatic comparisons. |
| Q179, Q181, Q182 | The old picker and one-practice-per-area rule are superseded. Internal groups remain. The 42 candidate labels are editorial drafts. |
| Q180 | Resolved by Q208. Custom creation is deferred. Keep personal context separate from the catalog behavior. |
| Q183 | Preserve existing plans and reminders as established. Selection never rewrites scheduled work. |
| Q184–188 | Earlier answers stay tied to their original source. Q215 to Q217 settle practice identity, returning, retention, source edits and weekly browsing. Layout remains open to testing. |
| Q189–192 | Covered by the approved discovery path, internal catalog, optional motivation and situation-based responses. |
| Q193–194 | Q213 and Q214 provide a mistake template and explicit routes to the plan editor or practice catalog. Note-to-plan creation already requires confirmation. |
| Q195 | No new separate module for preferences. Q205 covers editable practice preferences. Do not retain a separate incident log. |

## Prototype review

The [Practice first implementation plan](../development/PRACTICE_FIRST_PLAN.md) records the selected direction for My practices, post-setup discovery and the shared catalog.

Test optional discovery, historical browsing and reflective prompts. Verify Personalize suggestions is discoverable in My practices. Keep sensitive selections optional and local. The earlier [history concept](PRACTICE_HISTORY.md) is superseded by the current practice-based history requirements on that page.

## Q228–229 · Scope of preferences

Ask “What would you like to improve?” using the six Q207 choices. A person can skip or select several. These choices affect practice discovery only. The practice catalog uses discoveryGroups for browsing. There is no additional menu to manage a problem, track a category or rate a relationship. See [reflection decisions](REFLECTION.md).
