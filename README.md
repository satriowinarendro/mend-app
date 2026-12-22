# Mend

A private Android companion for people who want to show up more consistently in their relationships. Choose a behavior to practice, remember specific promises and reflect on what actually happened.

**Milestone - M0 foundation in progress**

The repository includes the product specifications, interactive prototype and a synthetic Android storage fixture. A repeatable Codex Cloud workflow can build and privately retrieve a release-like diagnostic APK. Android device verification remains pending. See [M0 evidence](docs/development/M0_FOUNDATION.md).

[Product requirements](docs/product/PRD.md) · [Scope and decisions](docs/product/BASELINE.md) · [User flows](docs/diagrams/End-to-end.md) · [Full documentation](docs/README.md)

## Engineering planning

Start with the [engineering plan](docs/development/IMPLEMENTATION_PLAN.md), [development workflow](docs/development/WORKFLOW.md), [Codex Cloud Android build](docs/development/CLOUD_ANDROID_BUILD.md), [architecture decisions](docs/architecture/PROJECT_STRUCTURE.md), [testing and distribution costs](docs/development/DISTRIBUTION.md), [milestone backlog](docs/development/BACKLOG.md) and [required skills](docs/development/REQUIRED_SKILLS.md). The first checkpoint is an encrypted offline restart on Android with synthetic data. See the [foundation evidence](docs/development/M0_FOUNDATION.md) for current checks and gaps.

**Pilot status.** [Engineering readiness](docs/development/IMPLEMENTATION_PLAN.md#engineering-readiness-review) · [Test coverage](docs/development/TESTING_STRATEGY.md#engineering-coverage-map) · [Release decision](docs/development/DEFINITION_OF_DONE.md). No Android candidate has been tested on a device.

**Personal backup decision.** The app database stays encrypted. A manually exported [JSON backup](docs/diagrams/End-to-end.md#personal-backup-and-restore) is readable by anyone with the file and survives Delete all.

## Try the prototype

Download [Mend-Prototype.html](docs/design/Mend-Prototype.html) using the file's download button. Open the downloaded file in a browser. Everything needed for the demo is in that file. Use fictional data. Refresh clears changes. Reminders, permissions, lock and backups are simulated.

| Choose a scenario | Try this |
|---|---|
| First open | Skip setup or find a practice from a familiar situation. |
| Everyday | Log capacity, add a thought, then open the journal. |
| After work | Choose Drained. Check the two due plans and the unchanged practice reminder. |
| Busy schedule | Open four simultaneous plans. Snooze one reminder and inspect its due time. |
| Journal | Compare one dot with four. Open a previous saved day, edit and return. |
| My week | Trace a count to a dated answer. Correct the answer and review the result. |
| Three months later | Find a note among 500 examples and revisit a previously active practice. |

<img src="docs/design/Mend-Capacity-Picker.png" width="410" alt="Mend capacity controls with four labeled water levels">

## Build from here

| Question | Start here |
|---|---|
| What must ship? | [Feature contracts](docs/product/FEATURE_REQUIREMENTS.md) and [acceptance criteria](docs/product/ACCEPTANCE_CRITERIA.md) |
| How do screens connect? | [Navigation](docs/design/INFORMATION_ARCHITECTURE.md), [screen states](docs/design/SCREEN_SPECIFICATIONS.md) and [module dependencies](docs/product/MODULE_IMPACTS.md) |
| What should it look like? | [Design system](docs/design/DESIGN_SYSTEM.md) and [design inventory](docs/design/INDEX.md) |
| What content is bundled? | [Practices](docs/content/PRACTICES.json), [questions](docs/content/CHECK_INS.md) and [editorial evidence](docs/content/REFLECTION_EVIDENCE.md) |
| How do offline alerts work? | [Reminder flow](docs/diagrams/End-to-end.md#local-reminder-delivery), [Android decisions](docs/architecture/NOTIFICATIONS.md) and [device checks](docs/development/NOTIFICATION_TESTS.md) |
| How do drafts and saved views stay in sync? | [State and local data access](docs/architecture/STATE_MANAGEMENT.md) |
| How is history stored and recovered? | [Data model](docs/architecture/DATABASE.md), [storage and recovery](docs/architecture/STORAGE_RECOVERY.md) and [database checks](docs/development/DATABASE_TESTS.md) |
| What stays private? | [Privacy requirements](docs/privacy/PRIVACY_REQUIREMENTS.md), [safety rules](docs/privacy/SAFETY_GUIDELINES.md) and [security review](docs/architecture/SECURITY.md) |
| What comes first? | [Validation status](docs/development/VALIDATION.md), [architecture](docs/architecture/ARCHITECTURE.md) and [delivery plan](docs/development/IMPLEMENTATION_PLAN.md) |

Read [AGENTS.md](AGENTS.md) before making changes. Keep all samples synthetic. Never commit personal journals, screenshots of real entries, credentials or backups.
