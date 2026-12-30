# Today and lock-screen polish

The approved visual direction is the corrected Today A layout and the Still water lock screen. Start from main `dee288013a11defa8c29b602cdee44a4d1b7edf67adbaa59f9122790ca2b50a3`, tree `29d32f9581d69326442b5c1216ee5b87fcf8f331fc22349a511784be02f1a8ea`. The release is 0.1.3, Android version code 5.

## Layout and behavior

- [x] P01 · Keep capacity and the reminder and pause links first on Today, including when plans exist.
- [x] P02 · Give the next timed plan the hero slot when due or within the existing 60-minute lookahead. Show the practice compactly below it. Without a featured timed plan, give the practice the full hero slot and make Quick check-in primary only in that full practice presentation.
- [x] P03 · Keep My practices and the shared reminder quieter. Group Journal and Review week under Reflect. Use clock artwork automatically for timed plans.
- [x] P04 · Remove the Your day, Office and Home presentation. Move Rest today and End rest into pause controls, retaining their existing scopes, data and confirmation alerts.
- [x] P05 · Present the centered cream lock screen with the original Still water illustration clipped to the approved view, a Lora title, explanatory copy and a full-width Unlock Mend action. Preserve authentication, lock lifecycle and privacy gating.
- [x] P06 · Audit routes and overlays for gutters. Correct overrides in the daily and capacity reminder sheets and any confirmed similar cases. Use 24 dp screen and 16 dp compact spacing, account separately for device safe areas, and retain keyboard reachability.

The approved Today A and lock previews are design references. Keep generated review boards out of the repository. The lock illustration is a local asset, and the original pixels remain intact.

## Verification

- [x] V01 · Review the diff for private data, unintended changes, and new runtime dependencies.
- [x] V02 · Run scoped formatting and TypeScript checks for touched files, plus focused behavior tests for Today and lock gating.
- [x] V03 · Review the actual lock gate with synthetic host or browser evidence at standard and enlarged text sizes, and inspect Today and affected overlays for horizontal overflow and reachable actions.
- [x] V04 · Record exact commands, observed results and any gaps below. Installed Android safe areas, system authentication, TalkBack and keyboard behavior require device verification.
- [ ] V05 · Confirm version and code, then follow the existing reviewed-merge and owner-build publication workflow. No separate pre-push full test suite or diagnostic APK is requested.

## Evidence

Host and browser evidence does not establish installed Android behavior.

| Check | Observed result |
|---|---|
| Lock gate | `./node_modules/.bin/jest --runInBand src/runtime/__tests__/AppLock.test.ts` passed 1 test. The protected child stays hidden through cancellation and appears after successful synthetic authentication. |
| Types and formatting | `./node_modules/.bin/tsc --noEmit` passed. ESLint passed for the lock gate, lock screen, shared action and gate test. Prettier passed for the changed lock files and version metadata. |
| Lock visual review | A local Chromium 158.0.8127.0 host ran `checkLock` from `scripts/verify-ui/lock-checks.cjs` against the real gate with synthetic device adapters at 390 × 844, 320 × 844 and 320 × 640. The latter two used 1.4× text. The review confirmed the clipped artwork, centered text, reachable Unlock action, cancellation and successful unlock. Native authentication, safe areas and TalkBack remain device checks. |
| Artwork | `assets/images/still-water-source.png` is the unchanged 2172 × 724 source. Its SHA-256 is `34f42cd98d8b7c63fb9dd5fced5f54e437fbda2b6b0150e590e09e87c0d9f56f`. The screen clips the approved right-hand region at runtime. |
| Scoped checks | `./node_modules/.bin/tsc --noEmit` passed. Scoped Jest for `src/features/today/__tests__/rules.test.ts`, `src/components/__tests__/layoutMath.test.ts`, `src/runtime/__tests__/AppLock.test.ts` and `src/screens/__tests__/todayPolish.test.ts` passed 18 tests. Scoped Prettier and ESLint on changed code and JSON passed. `git diff --check` passed. |
| Today browser | `MEND_CHROMIUM_EXECUTABLE=/tmp/chromium MEND_UI_OUTPUT_DIR=<evidence-directory> node scripts/verify-ui/run.cjs --daily-use` passed the daily setup and reminder flows, Today practice and timed-plan variants, reflection, rest, and multi-plan navigation at 390 × 844 and 320 × 640 with enlarged text. The hero surface contrast was 10.42 and the artwork did not overlap its heading. The focused tests also cover an Anytime plan with and without a practice. |
| Review | The diff contains no new runtime dependencies. Version 0.1.3 and Android version code 5 are set. Browser adapters use synthetic data. Installed Android behavior and the signed owner build remain separate checks. |
| Enlarged capacity labels | The picker uses two columns when the available width and system text scale make four columns too narrow. The four levels keep their order, artwork and touch targets. `node scripts/verify-ui/run.cjs --capacity` checks four columns at 390 × 844 and two at 320 × 640 with 1.4× text in Today and the capacity sheet. Android font scaling and TalkBack still need device verification. |

## Guidance and decisions

The [required guidance](REQUIRED_SKILLS.md) and the pinned UI/UX Pro Max sources linked in [AGENTS.md](../../AGENTS.md) inform the changes. Expo UI is available in this SDK, but the existing gate uses a branded action and native authentication, and the existing sheet and navigation patterns retain their behavior. Reuse the existing theme, safe-area ownership and keyboard handling. Vercel recommends Expo Image for local imagery, native navigation and scrollable safe-area-aware content. The approved light canvas and brand colors remain the visual source of truth. The native UI checklist favors labeled actions, readable text, touch targets and accessible decorative imagery.
