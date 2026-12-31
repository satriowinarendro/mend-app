# Mend v0.1 engineering plan

The approved [daily-use follow-up](DAILY_USE_FOLLOW_UP_PLAN.md), [Today and lock-screen polish](TODAY_POLISH_PLAN.md) and [Today's journal layout](TODAYS_JOURNAL_PLAN.md) have separate implementation and evidence checklists.

**Planning baseline · 21 December 2026.** The product handoff and browser prototype exist. No native implementation has started. This plan proposes delivery order and technical decisions. It does not change [product scope](../product/BASELINE.md) or authorize implementation.

**First milestone.** Show that a fictional journal entry survives an offline Android restart in encrypted storage, and that a missing key or failed migration leaves the original data intact. Validate the release configuration early. If either property fails, fix the platform decision before building feature screens.

Review the [project structure and dependencies](../architecture/PROJECT_STRUCTURE.md) for ownership and the [testing and distribution costs](DISTRIBUTION.md) for the proposed local build and pilot options.

The [database design](../architecture/DATABASE.md) defines the record boundaries. Use the [upgrade and recovery protocol](../architecture/STORAGE_RECOVERY.md) and [D01–D17 acceptance matrix](DATABASE_TESTS.md) alongside each milestone. The chosen starting point is direct SQLite with numbered migrations. Verify storage on Android before advancing.

Use the [state and data access contract](../architecture/STATE_MANAGEMENT.md) for late reads, edit conflicts, lock transitions and autosave. Start with local React state and refresh focused queries after commit. Exercise S01–S08 as the screens land.

The [development workflow](WORKFLOW.md) defines the proposed branch, dependency and local verification process. Run applicable C01–C05 exercises at M0. Keep signing for distribution local and verify C06 at M6. No GitHub Actions workflow is configured, to avoid hosted billing.

## Engineering readiness review

**Ready to start E1a when implementation is requested.** The repository contains planning material and a prototype. No native checkpoint has passed. The first deliverable is a clean, repeatable Android build. The first end-to-end proof is one fictional record surviving a restart offline. Neither requires a store account or the permanent application ID.

| Decision | Smallest useful step | Revisit when |
|---|---|---|
| One app and one protected database | Prove one connection, one migration and a failure path. Add only the records required by each feature. | Reconsider a database library if query mapping or migrations produce recurring defects. |
| Local state and refresh after commit | One editor, one typed query and a delayed-save test. Keep unrelated screens out of the editor's state. | Add a shared state library only for an observed workflow that outgrows its screen or route. |
| Native reminders | At M4 prove an explicitly timed one-time plan reminder and suppressed ineligible requests in the installed app. Use one adapter. | Build the broader scheduling mechanism only after that evidence. Reconsider the approach if privacy or suppression fails. |
| Recovery | At M0.5 round-trip one bounded, synthetic JSON fixture. At M6 implement and test full staged replacement and deletion. | Review encrypted portable backups before wider use. Keep the live store encrypted throughout. |
| Automation | Reuse the same assertions across [45 engineering scenarios](TESTING_STRATEGY.md#engineering-coverage-map) and [six user journeys](TESTING_STRATEGY.md#six-candidate-journeys). Start with local checks and the disposable Android build. | Automate stable repeated UI paths. Add hosted infrastructure only for an observed gap. |

**Keep these decisions separate.** Build and toolchain feasibility belong to M0. Wording, timing and accessibility are [open validation questions](VALIDATION.md). Confirm the permanent application ID, signing owner and distribution route before a pilot install. The [release decision](DEFINITION_OF_DONE.md#decision-rule) remains on hold until candidate evidence exists.

## Delivery sequence

The [backlog](BACKLOG.md) defines the units of work and acceptance IDs. A milestone is complete only when its exit evidence exists. The graph shows dependencies. The privacy and recovery path starts during foundation work.

```mermaid
flowchart TD
 A["M0 · Encrypted offline foundation"] --> B["M1 · First practice and Today"]
 A --> C["M0 · Recovery feasibility"]
 B --> D["M2 · Plans and routines"]
 B --> E["M3 · Journal and capacity"]
 D --> F["M4 · Notes and reminders"]
 E --> F
 D --> G["M5 · Weekly review"]
 E --> G
 C --> H["M6 · Recovery and release audit"]
 F --> H
 G --> H
 H --> I["M7 · Private pilot"]
```

| Stage | End-to-end result | Evidence to leave behind |
|---|---|---|
| D · Existing reference | Review the [seven demo scenarios](../../README.md) and [known gaps](VALIDATION.md). | Approved constraints are traceable. Browser checks count only as design evidence. |
| M0 · Foundation | Run a local development build and a self-contained release-like build. Persist and recover a synthetic record. Trial a bounded JSON round trip. | [Foundation checks](#m0--first-engineering-checkpoint) and version record. No real data. |
| M1 · First useful action | Skip onboarding or start a practice. Reopen offline, see the same concise cue, switch practice, inspect Help and set a pause. | Reach a useful action with permission denied. Preserve saved practices and past records. |
| M2 · Plans | Create a repeating promise and a one-time plan. Group simultaneous occurrences and handle independent outcomes. | A four-item group shows two rows and a count. One promised recurring action produces one occurrence. |
| M3 · Journal | Write through Today and Notes, add capacity events, optionally answer a practice question, then correct an earlier entry. | One local-day record. Adjacent times remain distinct. Changing capacity never alters prompts, plan order, practice text or pauses. |
| M4 · Notes and reminders | First prove [closed-app delivery checks](NOTIFICATION_TESTS.md#first-feasibility-check) for a one-time timed plan reminder. Find an older note, link or create a plan. Broader transition and plan reminders follow. | Preserve list position and private content. Group by alert time. Snoozing one item preserves due times and other alerts. |
| M5 · My week | Follow a seven-day summary to its source and back. Change practice and revisit prior weeks. | Corrected answer replaces its prior value. Independent plan outcomes and self-assessments remain separate. |
| M6 · Recovery and release | Restore onto a clean device with a new key. Exercise lock, interruption, Delete all, privacy and accessibility. | Signed artifact passes [release checklist](DEFINITION_OF_DONE.md). No unresolved exposure, unsafe contact behavior or silent loss. |
| M7 · Pilot | Run the voluntary four-week evaluation described in the [PRD](../product/PRD.md). | Review usability, recall and pressure without collecting personal journal data or adding telemetry. |

M2 and M3 can progress independently once the shared clock, record identity and navigation boundaries are defined. M4 depends on both because an alert can open a plan or capacity picker. M5 depends on their committed source records and can proceed without notification delivery. M6 completes integration across all record types. Use a single sequential workstream by default.

## M0 · First engineering checkpoint

### Starting assumptions

| Decision | Proposed direction | What changes the decision |
|---|---|---|
| Runtime | Expo SDK 58, React Native 0.88, React 19.3 and strict TypeScript. Select compatible patch releases and a supported Node version meeting Expo’s minimum when implementation starts. | A required native dependency fails the clean Android build or lacks maintained support. Verify the version matrix again before pinning. |
| Build | One app package, local Android builds and reproducible native configuration. Use a dev client for iteration and a bundled release-like build for privacy and offline checks. | Generated native changes fail to survive a clean build. Resolve configuration before relying on an artifact. |
| Persistence | SQLCipher via Expo SQLite. Protect the device key through SecureStore. Start with direct parameterized queries, ordered migrations and [one verified connection](../architecture/DATABASE.md#m0-connection-contract). | Reassess if isolation, migration safety or query latency fails the native checks. Require the same evidence for any future wrapper. |
| Navigation | Expo Router native stack and three native tabs. Test restoration, back, keyboard, lock and accessibility on Android. | A specific Android blocker requires a documented alternative within Router. |
| Presentation | Use the single approved light theme, native controls where suitable and virtualized long lists. Keep stored records in repositories. | Choose a list implementation using measured 500-note behavior and accessibility. Limit additional state libraries to proven cross-screen needs. |
| Backup | For personal v0.1, warn and export versioned plaintext JSON independently of the device key. Verify a separately keyed candidate before replacing the active store. | Reassess before wider distribution. File disclosure, cache handling and device memory determine whether this interim format is suitable. |

### M0 exit evidence

| Check | Future experiment with synthetic data | Pass condition |
|---|---|---|
| M0.1 · Reproducible build | Record exact SDK, package, Android toolchain and device versions. Build from a clean checkout twice. Capture the [APK inspection results](WORKFLOW.md#android-variants-and-privacy) and toolchain record. | A second build starts without undocumented native edits. The release-like build cold starts in airplane mode with the development server stopped. |
| M0.2 · Encrypted round trip | Verify SQLCipher availability on the open connection before any app schema or data writes. Set the key before reading application data. Write a fictional dated entry, close the process and reopen. | Cipher support is present, the entry survives and a plain SQLite connection cannot read the test schema. A build missing SQLCipher refuses to initialize personal storage. |
| M0.3 · Failure and migration | Simulate lost key access, cancelled local authentication, an interrupted migration and [overlapping reads and writes](TESTING_STRATEGY.md#m03--transaction-isolation) on disposable fixtures. | No replacement key or blank store is silently created for an existing database. Preserve the previous data, allow retry and show a safe recovery route. |
| M0.4 · Privacy boundary | Inspect the release-like merged manifest, cloud backup and device transfer rules, app switcher, logs and bundled assets. | No release internet permission, remote update dependence, private previews or automatic transfer of records and keys. Keep evidence free of personal content. |
| M0.5 · Portable recovery | Export synthetic JSON and restore on a second clean install. Test cancellation, malformed and valid edited files, resource limits and cache cleanup. | Record the choice or unresolved risk. The original store remains usable after failures. Require a proven round trip before real-data use. |

**Decision after M0.** M0.1 through M0.4 are the prerequisite for feature work. Record the M0.5 feasibility result before finalizing JSON size limits. Use only synthetic records throughout M0–M6. Repeat the full recovery drill at M6 after the schema is complete. Personal use starts only after the pilot decision.

## Reminder feasibility at M4

Use the [Android decision record](../architecture/NOTIFICATIONS.md) and [N01–N14](NOTIFICATION_TESTS.md). Use exact access for explicitly timed plan reminders and an app-private delivery snapshot. Verify the real in-Mend one-time flow with React stopped, including denied and revoked access, pauses, expiry and cancellation. Reconcile future eligible requests on return after force-stop and repeat the M0.4 privacy audit with native dependencies included. Android DND governs interruption. The 30-date recurrence window and 60-minute late limit remain trial values for broader scheduling.

## Decisions to keep explicit

- **Product owner before distribution.** Confirm the permanent Android application ID, signing ownership and initial distribution channel. Keep local trials independent of store accounts. The public repository name alone does not determine a package identity.
- **Engineering during M0.** Pin versions after compatibility checks, verify the connection and migration contract and document the file handling constraints. Estimate delivery dates after the native feasibility checks.
- **Design validation during M1 to M5.** Use [open questions](VALIDATION.md) for cue timing, writing timestamp behavior, prompt rotation, copy and large text. Keep the safety rules and fixed practice evidence model intact.

## Sources and decision boundaries

The [mandatory guidance](REQUIRED_SKILLS.md) informed the layout, navigation, list and state decisions. The engineering sequence and exit criteria are Mend proposals. These official sources establish platform constraints.

- [Expo SDK 58 release](https://expo.dev/changelog/sdk-58) and [version matrix](https://docs.expo.dev/versions/latest/) for the runtime combination.
- [Development builds](https://docs.expo.dev/develop/development-builds/introduction/) and [SQLCipher setup and detection](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/#sqlcipher) for testing native encryption support. A successful key command alone does not prove the cipher is available.
- [SecureStore](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/), [Android backup rules](https://developer.android.com/identity/data/autobackup) and [Expo permissions](https://docs.expo.dev/guides/permissions/) for the release audit.
- [Native tabs](https://docs.expo.dev/router/advanced/native-tabs/) and [local notifications](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/) for platform behavior. Verify everything on the chosen SDK and Android versions.
