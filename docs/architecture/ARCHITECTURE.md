# Local application boundaries

One repository and one Android app package. Use strict TypeScript, React Native, Expo development builds and Expo Router. Thin routes compose feature screens. Start with semantic StyleSheet tokens, local form state, injected time and explicit database access. The [project structure and dependency review](PROJECT_STRUCTURE.md) shows proposed paths, ownership, tradeoffs and when to add libraries.

| Layer | Owns | Allowed dependencies |
|---|---|---|
| Screens | Rendering, navigation, accessibility | Feature commands, query models, shared UI |
| Application | Save, reschedule, capture, restore, refresh | Domain functions and repository or device interfaces |
| Domain | Daily plan, eligibility, weekly patterns | Typed values, injected time, bundled content |
| Adapters | Expo SQLite with SQLCipher, SecureStore, LocalAuthentication, local notifications | Platform APIs and interfaces |

Feature screens never import another feature's database tables. An application command coordinates multi-record changes. Read models use persisted inputs. Domain functions return a plan and reasons without performing I/O. Commit a write before scheduling a reminder. Repair scheduling failures on the next foreground.

See the [current dependency map](../product/MODULE_IMPACTS.md). Use [Expo SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/), [SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/) and [the Android reminder decision](NOTIFICATIONS.md) as integration references. Verify native configuration against the pinned SDK in a real development build.

## Planned Android boundaries

The [engineering plan](../development/IMPLEMENTATION_PLAN.md) defines milestone order. These are proposed responsibilities for a future native implementation. The browser prototype remains a design reference.

| Boundary | Responsibility | Constraint |
|---|---|---|
| `src/app` | Route files and layouts, access gate, native tabs and stack | Use opaque IDs and dates for navigation. Keep journal text and plan descriptions out of route parameters. |
| `src/screens` | Screen bodies, forms, private subcomponents and accessibility | Preserve draft, focus and scroll position. The date being edited survives a midnight boundary. |
| `src/components` and shared theme | Reusable controls, fonts, tokens, artwork and motion preferences | Use the one [design system](../design/DESIGN_SYSTEM.md). Check native equivalents first. Keep decorative capacity icons out of the accessibility tree. |
| Application commands | Validate input, own the transaction and publish committed changes | Retry with the original command identity. Each intentional repeat tap is a separate event. |
| Domain and read models | Occurrence generation, eligibility, ordering and seven-day summaries | Inject local clock and zone. Capacity is visible in journal history only and on Today as the latest log. Keep it out of planning and evidence inputs. |
| Device adapters | Open protected storage, manage keys and permissions, schedule local alerts, handle backup files | Use one verified database connection boundary. No plaintext database fallback, device key export or remote services. |

### Commands crossing boundaries

| Event | Atomic change | After commit | Failure behavior |
|---|---|---|---|
| Edit a plan | Update future occurrences in scope and desired alert revisions together | Refresh grouped Today and reconcile pending local jobs | Preserve the saved plan if the OS rejects scheduling. Report the alert failure and retry reconciliation. |
| Write or check in | Bind to the original day, apply a revision check and upsert at most one answer per day and practice | Refresh the source journal and affected review period | Retain drafts on conflict. Never overwrite a newer revision silently. |
| Log capacity | Append an event using its own ID and original wall time | Refresh Today’s saved time, dated chart and Notes index | Undo removes one event. Keep attached writing as ordinary journal prose. |
| Apply a pause | Block unsafe native delivery first, then persist scope and invalidate ineligible desired alerts | Suppress relevant suggestions, cancel affected jobs and check again on tap | Stale notifications reveal no personal content. Keep manual access to plans and Help. |
| Restore | Check access and validate untrusted JSON in encrypted staging, preview counts, confirm and replace safely | Drop transient state, re-read current permissions and hold imported reminders for review | Cancel, invalid input or interruption must leave a recoverable store. Block entry while recovery is pending. |

Use narrow subscriptions and derive display values from committed records. Use stable item IDs and a virtualized list for long result sets. Test that recycled rows cannot display a previous note’s text or selection. Confirm foreground lock behavior before displaying any saved content. See [state ownership](STATE_MANAGEMENT.md), [data rules](DATABASE.md) and [security](SECURITY.md).
