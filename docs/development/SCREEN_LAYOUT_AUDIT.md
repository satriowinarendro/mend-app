# Screen layout and keyboard audit

This source audit covers the daily-use follow-up. It records where each surface gets its system insets and how its inputs scroll. Native cutout, keyboard, TalkBack and lifecycle behavior still require an installed Android check. Browser checks use synthetic data and cannot establish those properties.

## Ownership

- The root retains the existing safe-area provider and AppLock gate. The lock and storage fallback use `Screen safeTop` because they can render outside the route stack. The privacy mask and native secure-window behavior remain in place.
- `SafeAreaFrame` applies only edges not already owned by a parent. Native stack headers own the top edge on headed routes. Headerless routes own their top edge explicitly. The tab header owns top and side edges, and the tab bar owns the bottom and side edges.
- `Screen` and `Page` own the remaining side and bottom edges. Their scroll views use `contentInsetAdjustmentBehavior="never"` because the header and safe frame already own those edges.
- `KeyboardViewport` owns keyboard overlap on Android and iOS. It measures its window position for the native header or custom header offset. Form inputs reveal themselves in the visible scroll viewport after focus or keyboard resize. Scrolling remains enabled and handled taps reach actions while the keyboard is open. Long fields can reveal either end as they grow.
- Native transparent modals own a separate window. Sheet insets are read from the existing provider, with translucent system bars enabled for Android modals. The sheet applies side and bottom clearance and drops the system bottom inset while the keyboard is visible. Each input sheet measures its own scroll view. Native Android date and time dialogs retain platform ownership.
- Dismissing a capacity thought or custom reminder preserves its unsaved draft while the owning screen remains mounted. Explicit cancel of a failed capacity save discards that command. Private drafts are cleared on background according to the existing privacy behavior.

## Route and overlay coverage

| Surface | Source coverage | Input and scroll behavior |
| --- | --- | --- |
| Privacy gate and protected storage startup or recovery | `AppLock`, `StorageFallback`, `Screen safeTop` | Scrollable lock, retry and recovery controls outside the stack. |
| Index and welcome redirects | `app/index`, `(setup)/welcome` | Redirect only. The destination owns insets. |
| Setup discovery, situations and suggestions | `SetupDiscoveryScreen`, `SafeAreaFrame` | Headerless navigation and scrolling content own all edges. |
| Setup catalog and practice detail | `M1RouteScreen`, `CatalogScreen`, `Page` | Header owns top. Search uses keyboard-aware list scrolling. |
| Finish setup | `FinishSetupScreen`, `Screen safeTop` | Headerless controls and optional reminder entry remain scrollable. |
| Today, Plans and Notes tabs | `TabFrame`, `MendTabBarView`, tab screen lists | Header and tab bar own their respective edges. Notes search and filters use the keyboard-aware list. |
| Add and capture menu | `add`, `Screen safeTop`; `capture/[kind]` | Add owns top inset. Capture uses the native header and the shared form scroll. |
| Note editor, detail and archive | `NoteEditor`, `NoteRouteViews`, `notes/archive`, `NotesBrowser` | Detail and archive own headerless edges. Editor, search and date/tag filters scroll above the keyboard. |
| Daily journal and writing guidance | `JournalScreen`, `JournalGuidancePanel` | Native header owns top. Writing and recovery scroll separately. Guidance search uses the list viewport. Existing focus and selection restoration remains in place. |
| Capacity picker, history, edit and thought | `CapacitySheet`, `useCapacityFlow`, `CapacityToast` | Native modal owns sheet insets and keyboard overlap. Thought draft survives ordinary dismissal. Toast uses the system bottom inset. |
| Plan creation, editing, details and links | `PlanEditor`, `PlanRouteViews`, `PlanDetail` | Shared form scroll keeps title, fields and Save reachable. |
| Plan date, time, practice and reminder pickers | `PlanPickerDialog`, `PlanPracticePicker`, `ReminderPicker` | Native date and time picker on Android. Practice and reminder sheets scroll, with keyboard handling for custom amounts. Back and Close retain custom drafts. |
| My practices, discovery, pause and day changes | `M1RouteScreen`, `PracticeScreens`, `DiscoveryScreens`, `TodayScreens` | Shared page or safe list ownership. Practice cue editing and search use keyboard-aware scrolling. |
| My week, days, history and impressions | `review/*`, `ReviewScreens` | Shared screen scroll and safe practice selector sheet. History search stays reachable. |
| Settings, privacy, lock settings and help | `ReminderSettingsScreen`, `AppLockSettingsScreen`, `PrivacyScreens`, `help` | Shared screen scroll for settings, confirmations and help. |
| Restore, preview and deletion | `restore`, `PrivacyScreens`, `StorageFallback` | Header or headerless fallback owns top. Confirmation and retry actions remain in scroll content. |
| Daily and transition reminders | `DailyCheckInControls`, `TransitionRemindersScreen`, `ReminderSettingsScreen` | Native sheets use the shared modal viewport. Custom transition labels scroll above the keyboard. |
| Reminder destination and unavailable routes | `ReminderDestinationScreen`, `M1RouteScreen`, `capture/[kind]` | Shared screen or page handles remaining edges. |
| Development diagnostics | `FoundationCheck` | Existing independent safe-area view covers the synthetic diagnostic surface. |

## Horizontal spacing

The [design system](../design/DESIGN_SYSTEM.md) supplies the 16 and 24 dp spacing tokens. Standard screen content uses 24 dp gutters. Compact cards and sheets use at least 16 dp. System insets are independent of these design gutters.

The content begins after the system inset and design gutter on each side.

The shared screen frame owns the system edges and the screen content owns its gutter. Sheets use `useSheetInsets` to add the requested gutter to each side inset once. Their scroll content owns vertical spacing only. The bottom system inset remains at least 16 dp when the keyboard is hidden and is replaced by the 16 dp minimum while the keyboard is visible. The keyboard viewport retains responsibility for keyboard overlap.

The Daily and transition reminder editors previously combined a horizontal shorthand on the sheet with physical side padding from the inset hook. The physical values could replace the 24 dp gutter with zero. The capacity sheet also used 14 dp at narrow widths. The shared sheet calculation now preserves the gutter and the compact capacity sheet uses 16 dp. The practice and review selectors and the plan reminder sheet use the same ownership. No additional horizontal padding is applied inside those sheets.

## Source and screenshot review

The following inventory records the source owner and the evidence available for each route family. Screenshot names refer to the synthetic browser review at source `dee2880` in `ui-dee288013a11.PYzCWVmP`. Those images show the previous source and do not establish native system insets. The focused gutter check exercises the changed editors and capacity sheet at both sizes.

| Route or surface | Gutter and inset source | Previous browser evidence and disposition |
| --- | --- | --- |
| Welcome, setup discovery and suggestions | Headerless `SafeAreaFrame`, `SetupDiscoveryScreen` nav and content | `evidence-setup-find-*`, `evidence-setup-situation-*`, `evidence-setup-suggestions-*`. Changed the 23 dp outer gutter to the 24 dp token. |
| Finish setup, Add, capture, help, unavailable routes | `Screen`, with `safeTop` for headerless routes | `evidence-finish-setup-*`. Shared 24 dp content and 16 dp cards retained. |
| Today, Plans and Notes tabs | `TabFrame` owns header edges, tab bar owns bottom and sides, screen lists own gutters | `evidence-today*`, `evidence-plans`, `evidence-notes-*`. Retain 24 dp content, with the existing wider Notes layout. |
| My practices, discovery, practice details, pause and day changes | `Page` and `CatalogScreen` use the shared safe frame and scroll content | `catalog-320x640-1.4`, `discover-390x844-1`, `paused-320x640-1.4`. Shared 24 dp content retained. |
| Journal, writing guidance and earlier dates | `JournalScreen` and `JournalGuidancePanel` own scroll content, frame or route header owns system edges | `evidence-journal-*`. Keep 24 dp outer content and compact cards. |
| Notes search, filters, detail, editor, archive and link selection | `NotesBrowser`, `NoteRouteViews`, `NoteEditor` and shared `Screen` | `evidence-notes-*`, `evidence-note-detail`. Retain list gutters and card padding. |
| Plan editor, details, links and reminders destination | `Screen` owns 24 dp content, native header owns top | `planEditor-*`, `plan-title-error-*`, `replace-*`. Retain the shared screen gutter. |
| Review week, days, history and impressions | `Screen`, compact cards and the review selector sheet | `evidence-review-*`, `evidence-review-days-*`. Selector now uses shared 16 dp sheet padding. |
| Settings, privacy, restore and deletion | `Screen` and `StorageFallback`, headerless startup uses `safeTop` | `evidence-backup-*`, `evidence-app-lock-*`. Retain 24 dp content. Lock uses a separate safe frame and 24 dp content. |
| Daily reminder and transition reminder editors | Shared modal inset hook and keyboard viewport | `evidence-transition-editor-*` showed the confirmed missing side gutter. Daily had the same style conflict in source. Both now use 24 dp inside the system insets. |
| Capacity picker, list, correction and thought sheet | Shared modal inset hook and keyboard viewport | `evidence-capacity-single`, `evidence-capacity-multiple`, `evidence-capacity-large-text`. Retain 24 dp at normal width and use 16 dp at compact width. |
| Plan reminder and practice selectors | Shared modal inset hook, scroll content | `evidence-reminder-picker-*`, `evidence-reminder-custom-*`. Preserve 16 dp and remove duplicate content padding. |
| Date and time pickers | Android native dialog, iOS dialog overlay with safe insets | `evidence-plan-date-*`, `evidence-plan-time-*`. Platform picker ownership retained. |
| Reminder destination and diagnostics | Shared `Screen` or `FoundationCheck` safe frame | Destination flows were covered by the previous browser interaction run. Diagnostics has a 24 dp content inset. Native dialogs and alerts require device checks. |

The source review covers the route files under `src/app`, the screen components they render and all seven React Native modal sites. The visual review inspected the 86 available screenshots from the previous source and the approved design system. The new focused browser check covers actual content edges for Daily, transition, capacity, capacity thought, plan practice, plan reminder, custom reminder and review selector sheets. It exercises Save and Close, focus and scrolling in a reduced viewport. Browser adapters report zero system insets and cannot display the Android keyboard.

## Verification

Focused host tests cover edge ownership, sheet padding with asymmetric insets, scroll geometry, capacity draft dismissal and failed-save cancellation, and custom reminder draft retention. These tests use synthetic values. The sheet gutter browser check exercises 390 × 844 at normal text size and 320 × 640 at 1.4× text. Record its actual result with the build evidence.

The focused layout math suite passed 6 tests. The focused sheet browser check passed at both sizes using Chromium 158.0.8127.0 and synthetic data. It measured the rendered content edges and reached Save and Close after scrolling. The thought editor retained focus before the viewport was reduced. The shared browser runner also invokes this check during the normal review and with its `--reminder` option.

On an installed Android build, test gesture and three-button navigation, a cutout device in portrait and landscape, a small screen and large system text. Open the keyboard on each form and custom sheet, type enough for multiline growth, scroll to the last field and Save, dismiss with Back, reopen and check the draft. Check keyboard focus, header and tab clearance, TalkBack, lock, app switching and protected startup. Record the device, OS, build and observed results. No physical device was available during this source audit.

## Guidance

The pinned [Expo guidance](REQUIRED_SKILLS.md) and [keyboard guide](https://docs.expo.dev/guides/keyboard-handling/) informed keyboard avoidance on edge-to-edge Android. The [Vercel safe-area rule](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills/rules/ui-safe-area-scroll.md) informed single ownership of insets. The [native UI checklist](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/dfb47a4fd6861a50da10e1591ea78d74fe583e1b/.claude/skills/ui-ux-pro-max/references/pro-rules.md) informed focus, system-bar clearance and scrolling review. Existing Mend designs and privacy behavior remain the design constraints.
