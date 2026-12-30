# Mend v0.1 · decision and coverage matrix

21 December 2026 · Product and design handoff · Android first

**Status.** The functional scope is ready for handoff. The preferred visual direction is the light hybrid design with four local landscapes, the illustrated water-level picker and a daily dot chart even for one observation. The demo exercises the flows with synthetic data. Copy, platform feasibility and usability still require validation. This milestone contains specifications and design references only.

## Reading order

1. [PRD](PRD.md) and [MVP boundary](MVP_SCOPE.md) define the user, outcome and exclusions. [Privacy](../privacy/PRIVACY_REQUIREMENTS.md) and [safety](../privacy/SAFETY_GUIDELINES.md) apply to every surface.
2. [Feature requirements](FEATURE_REQUIREMENTS.md), the current decisions below and the [acceptance scenarios](ACCEPTANCE_CRITERIA.md) define behavior. Where a legacy example disagrees, follow the current contract. Each F number in the table maps to a feature and its corresponding test.
3. Use [current diagrams](../diagrams/End-to-end.md), [module impacts](MODULE_IMPACTS.md) and [navigation](../design/INFORMATION_ARCHITECTURE.md) to trace effects across screens. [Design index](../design/INDEX.md) distinguishes current controls from earlier studies.
4. [Validation status](../development/VALIDATION.md) separates walkthrough results from open design and device checks. Technical selections in the architecture folder are planning assumptions until validated in a native build.

## Product contract

| Capability | What the person can do | Reference |
|---|---|---|
| F01 · First launch | Start, restore, skip questions or discover a practice from an optional preference and familiar situation. Reach Today without registration, typing or notification permission. | [Discovery](../design/PRACTICES.md) |
| F02 · My practices | Choose one main and up to two additional practices. Keep unlimited saved options. Six browse groups organize 42 behaviors across 14 internal areas. Personalize context and wording. Starting or switching never creates a plan, resets history or changes commitments. | [Practice questions](../content/CHECK_INS.md) |
| F03 · Routines | Use one-time or recurring plans. A promise and a reminder are independent options. A routine may be tied to a situation. Never create a failure from a cue that did not occur. | [Plans](../design/NOTES_AND_PLANS.md) |
| F04 · Today | Show capacity and its controls first. Keep the next time group easy to see, promises first, with two rows and a count for extras and a later preview. Keep the eligible practice cue below. With a clear schedule, give the main practice more space. | [Rules](../architecture/RULES_ENGINE.md) |
| F05 · Capacity | One tap logs Plenty, Enough, Low or Drained. Every tap saves a timed moment. Optional writing, Undo and later correction. Only an explicit pause changes reminder scope. | [Capacity](../design/CAPACITY.md) and [controls](../design/DESIGN_SYSTEM.md) |
| F06 · Notes | Search locally, filter, pin, archive and retrieve a detail. Show up to three pins. Showing a pinned note on Today requires separate opt-in. Link an existing plan or confirm a new draft. | [Notes and links](../design/NOTES_AND_PLANS.md) |
| F07 · Plans | Group by date and time. Keep Anytime, Later, Done and Still open distinct. Snooze changes an alert only. Preserve individual occurrences and their explicit outcomes. A follow-up is another plan. | [Journeys](USER_FLOWS.md) |
| F08 · Add | Offer exactly Plan something and Save a note from each tab. Preserve origin on return. No duplicate saves or unsolicited conversions. | [Navigation](../design/INFORMATION_ARCHITECTURE.md) |
| F09 · Journal | Share one note per original local date. Write freely at any time. Quick check-in records a structured answer. Help me write offers optional prompts and templates. Earlier dates open for reading with Edit. Arrows skip dates without entries. | [Daily journal](../design/DAILY_JOURNAL.md) and [menus](../design/JOURNAL_MENUS.md) |
| F10 · My week | Open a rolling seven-day review. Count at most one saved answer per practice per date. Show exact answer labels, source dates, linked plan outcomes and optional personal impressions separately. Switching practices preserves earlier weeks. | [Review](../design/FOCUS_PROGRESS.md) and [history](../design/PRACTICE_HISTORY.md) |
| F11 · Reminders | Enable local reminders deliberately, with opt-in transitions and separate contact or full pauses. Explicitly timed plan reminders use exact alarm access. Android DND controls interruption. No Mend quiet hours in v0.1. Group by delivery time. Use fixed category titles and validate the destination after unlock. | [Notification rules](../architecture/NOTIFICATIONS.md) |
| F12 · Privacy and help | Reach Help without logging an incident. Use the optional app lock, encrypted local storage and an explicitly confirmed, unencrypted JSON backup for personal v0.1. Preview and confirm restore. Confirm Delete all separately. User-held copies remain independent. | [Security](../architecture/SECURITY.md) and [privacy](../privacy/PRIVACY_REQUIREMENTS.md) |

## Decisions that replace earlier concepts

| Earlier concept | Current rule |
|---|---|
| Focus ranking, a relationship challenges menu or a learning program | Practices are the unit of action and history. Discovery preferences are optional. No lessons, custom practices or custom check-in logic. |
| Care guide, commitments and follow-ups as distinct destinations | Three tabs only. Keep details in Notes, schedule action in Plans, open My practices and My week from Today. |
| Evening-only reflection | Write any time. The same note opens from all entry points for a date. A timed reminder is optional. |
| Shorter or suppressed reminders on depleted days | Keep the same concise reminder. A smaller action can appear inside details only when meaningful. “Let me check” buys time. Consulting before deciding is still the behavior. |
| Capacity as a planning input | The journal displays timed observations in equally spaced columns. No scores, inferred values, multi-day trends or automatic changes to prompts, practice, plans, pins or alerts. |
| Automatic interpretation of difficult entries | No scanning prose, diagnosing, assigning blame or asking for contact. A voluntary private pause always remains available. |
| Progress inferred from activity | Writing, capacity entries, time in the app and unchecked plans never produce practice credit. No occasion, mixed, uncertain and unrecorded remain distinct where offered. |
| Shared account, AI, subscription or paired app | Individual, free, local-only and offline. Donations are deferred. No accounts, pairing, analytics, backend or AI. |

## Content and data boundaries

The [reflection decisions](../design/REFLECTION.md) govern 28 writing prompts, including 13 default-eligible and 15 context-only prompts, five manually selected templates and 42 versioned practice questions. At most one proactive question per person per local day. Manual requests have no cap. Only the main practice can supply a matching default. Without a match, offer “What’s on my mind?” Topic choices stay local to that request. A check-in for an inactive practice does not activate it.

Use the [catalog and migration rules](../architecture/DATABASE.md) to preserve historic labels, answer keys and the original local date. Keep plan outcomes independent of journal responses. Pauses and permission changes preserve due records. Show support without a forced return to a conversation.

Decision numbers in the supporting documents identify discussed topics. Gaps have no implied approval. The current contracts above consolidate the adopted outcomes.
