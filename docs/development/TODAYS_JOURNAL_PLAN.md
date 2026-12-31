# Today's journal · Writing first

The owner approved Option A, Writing first. This follow-up implements the
[F09 journal contract](../product/FEATURE_REQUIREMENTS.md#q219-b-and-q220),
[Q219–220](../design/JOURNAL_MENUS.md) and
[Q254–262](../design/DAILY_JOURNAL.md#daily-capacity-chart-and-journal-history).
The local design review is the reference for hierarchy. It uses fictional content.

## Implementation checklist

- [x] J01 · Give today's journal one Back action and an accessible Journal actions menu. Keep the date and save state near the heading. Keep the native stack header for earlier dates and loading or error states.
- [x] J02 · Put the two optional writing tools above the existing ordered editor. Keep them in the scroll flow and stack them at narrow widths or enlarged text settings. Preserve selection, prompts, check-ins and manual writing.
- [x] J03 · Put today's My capacity below the editor. Keep the existing chart, exact times, list, correction and logging. Preserve the historical chart and reading and editing controls.
- [x] J04 · Move Create a plan and Find a practice into Journal actions. Flush before navigation, retain drafts on failure and preserve the journal date and position on return. Keep the same destinations and never copy prose to a plan.
- [x] J05 · Emphasize Add to journal in Help me write. Show the practice title first and the role as a separate accessible label in Quick check-in. Retain question selection, editing and browsing.
- [x] J06 · Update version metadata for 0.1.5 and Android version code 7. Review the diff for private data, dependency, database, notification and permission changes.

## Verification checklist

- [x] V01 · Exercise focused journal navigation, failed leave and recovery, history and selection restoration with synthetic data.
- [x] V02 · Review browser layout at 390 × 844 and 320 × 640 with 1.4× text. Check order, 48 dp targets, menu dismissal, chart controls and writing flow.
- [x] V03 · Review types, formatting, lint and diff. The owner workflow runs the full strict host checks and browser review after merge.
- [ ] V04 · Verify system Back, keyboard, safe areas, TalkBack, font scaling and app-switcher privacy on installed Android. Browser and host results leave these checks pending.
- [ ] V05 · Review and merge the pull request, verify the exact GitHub main commit and build the signed owner APK once with `--ui`. Record artifact identity and remaining device evidence under the existing release workflow.

## Guidance and boundaries

The [required sources](REQUIRED_SKILLS.md) and pinned UI/UX Pro Max guidance
in [AGENTS.md](../../AGENTS.md) inform this layout. Expo's native UI and UI
guidance were checked for SDK 58. The existing Router stack, safe-area
ownership, keyboard-aware scroll view and theme remain in use. The custom
top bar provides the approved single Back and named overflow action for
today. The existing control pattern preserves the branded editor and
avoids adding a native dependency. Vercel's navigation, Pressable, list
and derived-state rules support keeping the existing stack, virtualized
pickers and shared state. The UI checklist informed labeled targets, text
contrast, reflow and predictable dismissal.

The existing light theme and local fonts remain the design source of truth.
No data model, notification, permission, security or runtime network changes
are included. Historical entries retain their original controls and chart
placement. The original local date remains bound to the editor across midnight.

## Evidence

- `npm test -- --testTimeout=30000 src/navigation/__tests__/navigation.test.ts src/screens/__tests__/journalGuidance.test.ts src/storage/__tests__/journalRepository.test.ts src/storage/__tests__/capacityRepository.test.ts src/screens/capacity/__tests__/capacityPresentation.test.ts src/screens/capacity/__tests__/capacityFlow.test.ts` passed 6 suites and 81 tests. The navigation test covers action dismissal, failed save, retry and return from both destinations.
- `MEND_CHROMIUM_EXECUTABLE=<local Chromium> node scripts/verify-ui/run.cjs --journal` passed. The browser checked writing order, target heights, text reflow, cursor restoration, history and save recovery. The normal and enlarged layouts and action sheet were visually inspected.
- `MEND_CHROMIUM_EXECUTABLE=<local Chromium> npm run verify:ui` passed the full browser review, including capacity charts, logging, Undo, correction and history. Screenshots were inspected locally and remain outside Git.
- `npm run typecheck`, `npm run lint`, `npm run format:check` and `git diff --check` passed. Installed Android behavior and the signed owner release remain pending under V04 and V05.
