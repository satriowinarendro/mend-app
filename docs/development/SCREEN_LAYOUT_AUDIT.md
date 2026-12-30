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

## Verification

Focused host tests cover edge ownership, scroll geometry, capacity draft dismissal and failed-save cancellation, and custom reminder draft retention. These tests use synthetic values. Browser review should include narrow and enlarged-text forms, sheet dismissal, normal scrolling and reaching Save. Record its actual result with the build evidence.

On an installed Android build, test gesture and three-button navigation, a cutout device in portrait and landscape, a small screen and large system text. Open the keyboard on each form and custom sheet, type enough for multiline growth, scroll to the last field and Save, dismiss with Back, reopen and check the draft. Check keyboard focus, header and tab clearance, TalkBack, lock, app switching and protected startup. Record the device, OS, build and observed results. No physical device was available during this source audit.

## Guidance

The pinned [Expo guidance](REQUIRED_SKILLS.md) and [keyboard guide](https://docs.expo.dev/guides/keyboard-handling/) informed keyboard avoidance on edge-to-edge Android. The [Vercel safe-area rule](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-native-skills/rules/ui-safe-area-scroll.md) informed single ownership of insets. The [native UI checklist](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/dfb47a4fd6861a50da10e1591ea78d74fe583e1b/.claude/skills/ui-ux-pro-max/references/pro-rules.md) informed focus, system-bar clearance and scrolling review. Existing Mend designs and privacy behavior remain the design constraints.
