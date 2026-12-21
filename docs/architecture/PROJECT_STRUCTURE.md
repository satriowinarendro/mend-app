# Android project structure and dependency review

Proposed for one Expo app at the repository root. No scaffold exists. Add each directory when the first use case needs it. Keep the prototype, fixtures and decision records under their existing paths. Never bundle the demo as the native product.

## Where a change belongs

| Proposed path | First responsibility | Boundary |
|---|---|---|
| `src/app/_layout.tsx` | Mount the runtime and handle startup, recovery, lock and entry destinations | Display a safe surface until access is allowed. Keep private route content unmounted while gated. |
| `src/app/(tabs)/` | `_layout.tsx` and thin `index.tsx`, `plans.tsx` and `notes.tsx` routes | Today, Plans and Notes. Add routes as their features land. |
| `src/app/journal/[day].tsx` | Validate a calendar day and open one editor above tabs | Today and past days use the same screen. Preserve the caller and the original date. |
| `src/screens/` | One folder per screen with local controls, draft state and accessible interactions | Read models and invoke commands. No database, permission or scheduling calls here. |
| `src/components/` and `src/theme/` | Shared controls, type, spacing and color tokens | Start controls near their screen. Share when behavior and appearance repeat. |
| `src/features/` | Group rules, commands and query functions by responsibility below | Expose named operations. Keep rule functions free of React and device I/O. Add interfaces only at real boundaries. |
| `src/storage/` | Open and verify the store, serialize operations, migrate and execute parameterized SQL | Only this module accesses the live SQLite handle. Return typed records. |
| `src/device/` | Clock, key protection, authentication, notifications and file access | Wrap device behavior for tests. Keep platform handles out of feature rules. |
| `src/runtime/` | Construct adapters and inject operations into screens. Coordinate access, foreground refresh and store replacement. | Own lifetime and wiring. Leave business rules in features. |

The [Router conventions](https://docs.expo.dev/router/basics/core-concepts/) reserve the app directory for routes and layouts. Use the [required guidance](../development/REQUIRED_SKILLS.md) for native navigation, rendering and lists. Colocate tests with their owners outside the route directory. Keep physical-device journeys separate.

## Who owns a change

Arrows show who calls or supplies what. Infrastructure receives work through narrow interfaces. A screen never needs to manage a transaction.

```mermaid
flowchart TD
  Route[Route] --> Screen[Screen]
  Screen --> Read[Queries]
  Screen --> Write[Commands]
  Read --> Rules[Pure rules]
  Write --> Rules
  Read --> Store[Storage interface]
  Write --> Store
  Write --> Device[Device interfaces]
  Runtime[Runtime] -->|supplies| Store
  Runtime -->|supplies| Device
```

| Feature under `src/features/` | Authoritative data or decision | Consumers |
|---|---|---|
| `practices` | Bundled definitions, selection history and private cues | Today and check-in choices. Journal preserves the actual question and answer version. |
| `plans` | Plan, recurrence, promise flag, occurrence and explicit outcome | Today, reminders and weekly review. No separate promise workflow. |
| `journal` | Dated blocks, structured answers and capacity events | Notes index, Today and history. Exclude capacity from scheduling, prioritization and evidence. |
| `notes` | Ordinary notes and a combined search over notes and dated journals | Open the original editor by identity. Creating a linked plan delegates to Plans. |
| `today` and `review` | Derive the daily view and weekly evidence from committed records. Review owns optional self-assessments. | Recompute on edits. Follow evidence back to the original source. |
| `reminders` | Derive eligible jobs from saved intent, current permission, pauses and time | Plan changes persist revised intent in the same transaction. Reconcile OS jobs afterward. |
| `recovery` | Validate backup, stage replacement and coordinate Delete all | Runtime blocks access until recovery completes. Reopen under a new session. |

For a cross-feature write, put one command at the initiating action. For example, creating a plan from a note validates the source and commits the plan, optional link and reminder intent together. A failure leaves the original note untouched. Share the plan rules, never call a second screen or enqueue a nested transaction. See [command outcomes](ARCHITECTURE.md#commands-crossing-boundaries).

## Dependencies by need

These are recommendations for the first implementation. The [engineering plan](../development/IMPLEMENTATION_PLAN.md) defines the version checks. The choice to defer a library reflects Mend’s current workload.

| Decision | Initial approach and cost | Evidence for a change |
|---|---|---|
| Keep at M0 | Strict TypeScript, Expo development build, React Native, Router, Expo SQLite with SQLCipher and SecureStore. Native configuration requires separate release checks. | Prove the protected restart and recovery path on Android before feature work. |
| Start with SQL | Versioned migrations, bound parameters and explicit row mapping. We own migration ordering and type checks. | Evaluate [Drizzle](https://orm.drizzle.team/docs/sqlite/connect-expo-sqlite) if repeated mapping or schema drift becomes costly. Re-run connection, rollback and upgrade tests before adoption. |
| Defer Zustand | Router owns navigation. React owns drafts. Refresh small read models after commits. This requires explicit invalidation tests. | Show a transient workflow spanning independent screens that cannot be owned cleanly by their common parent. Never mirror the database. |
| Defer React Hook Form | Use local state or a reducer for short forms and ordered journal blocks. We handle field errors and dirty state. | Revisit if several editors duplicate complex dependent validation and focus handling. |
| Validate external data | Validate catalog fixtures and all imported data. Consider [Zod](https://zod.dev/basics) at the first shared runtime schema. TypeScript alone cannot validate imported files. | Adopt if it removes duplicate checks and handles supported versions and bounded input. Keep size limits and reference checks separate. |
| Decide calendar tooling before M2 | Inject clock and zone in M0. Compare date-fns with zone support against actual recurrence and travel fixtures. | Require correct gaps, repeated hours, local days and original timestamps. Avoid hand-written offset arithmetic. |
| Use native controls first | Router native stack and [native tabs](https://docs.expo.dev/router/advanced/native-tabs/), Expo UI where suitable, StyleSheet tokens and a [FlatList](https://reactnative.dev/docs/0.88/flatlist) baseline. | Profile 500 notes with search, large text and TalkBack. Add a recycler only for measured issues and retest row identity. |
| Stage device modules | Evaluate the [closed-app reminder adapter](NOTIFICATIONS.md) at M4, optional authentication when exercising lock behavior and backup tooling after recovery evaluation. | Require on-device behavior and offline operation. A declined permission leaves the app usable. |

Keep [tests](../development/TESTING_STRATEGY.md) proportional. Start with rule tests and native storage checks. Add component tests with the first screens and automate stable device journeys. Keep the [distribution path](../development/DISTRIBUTION.md) independent of paid services.
