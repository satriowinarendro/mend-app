# Mend | A private relationship habit companion

Android MVP · 21 December 2026 · Product and design handoff

**Mend helps you remember what matters in your relationship, practice showing up differently and learn from everyday experiences.**

[Current baseline](product/BASELINE.md) · [Screen and asset index](design/INDEX.md) · [Validation status](development/VALIDATION.md)

**Capacity picker** · [Illustrated controls](design/Mend-Capacity-Picker.png) · [Design details](design/DESIGN_SYSTEM.md). Open Everyday, tap a level, then choose Today’s journal → Log now.

**Start with [the clickable prototype](design/Mend-Prototype.html) and [the daily chart and journal history Q254–Q262](design/DAILY_JOURNAL.md).** Choose Journal to see a single entry. Use the previous arrow to see four entries, seven entries and a writing-only day. For [capacity logging Q244–Q253](design/CAPACITY.md), try After work → Drained → Today’s journal. Example data and times are fictional. Refresh clears changes. Device alerts, lock and backup are simulations. The written decisions govern if older static examples differ. The earlier discussion Q236 to Q243 is not a separate approval.

See [reflection decisions Q228–Q235](design/REFLECTION.md), [the two journal actions and prompt selection](design/JOURNAL_MENUS.md), [the first three months](design/First-Three-Months.html), [journal and history decisions Q211 to Q217](design/PRACTICE_HISTORY.md), [decisions Q196 to Q210](design/PRACTICES.md) and the [current navigation](design/INFORMATION_ARCHITECTURE.md). The person manages practices, plans and notes. The tabs are Today, Plans and Notes. Today opens My practices directly. Internal categories organize suggestions and never require a selection.

| Review the proposed screens | What to check |
|---|---|
| [Two journal actions](design/Mend-Journal-Actions.png) | Free writing, optional check-in and guided choices |
| [Writing topics](design/Mend-Writing-Topics.png) | Search and add a question by topic |
| [Practice catalog](design/Mend-Browse-Practices.png) | Answer without activating a practice |
| [One mixed day](design/Mend-Mixed-Day.png) | Answer once for a day with different outcomes and write about it |
| [Weekly review and return](design/Mend-Review-Return.png) | Follow a practice across several months |
| [Earlier entries](design/Mend-Earlier-Entries.png) | Open the original note and correct an answer |
| [One daily journal](design/Mend-Open-Journal.png) | Write at any time, add optional answers and continue in the same note |
| [First steps](design/Mend-First-Steps.png) | Recognize a situation, browse directly or skip |
| [First practice](design/Mend-First-Practice.png) | Choose an action and see Today without any tasks |
| [My practices](design/Mend-My-Practices.png) | Find the practice when two plans take priority |

[Daily journal](design/DAILY_JOURNAL.md), [weekly review](design/FOCUS_PROGRESS.md) and [Notes and Plans](design/NOTES_AND_PLANS.md) remain in effect. See the [practice history](design/PRACTICE_HISTORY.md). The new architecture replaces the earlier focus menu and ranking by area. Older screenshots and static diagrams remain for reference. The new screen pairs illustrate proposed layouts. Current catalog wording and eligibility take precedence over all legacy examples. The [updated flow diagrams](diagrams/End-to-end.md) and current written requirements take precedence.

Direction D uses a single light theme with four local landscapes. [Earlier walkthroughs](design/Mend-Walkthroughs.pdf) still illustrate the Notes and Plans lists. Use [the journal](design/Mend-Daily-Journal.png) in place of evening-only reflection. The [original screen set](design/Mend-Screens.pdf) uses older labels. The next milestone is an offline Android development build. The HTML demo is a behavioral reference.

For background, see [the eight earlier diagrams](diagrams/Mend-Diagrams.pdf) or [the text and dependency table](product/MODULE_IMPACTS.md). Edit the eight pages in the [draw.io source](diagrams/Mend-Diagrams.drawio). Connectors use fixed coordinates, so realign them after moving boxes. PNGs 01 through 08 match the PDF pages. [Mermaid diagrams](diagrams/End-to-end.md) show the whole cycle and the sequence of updates.

| Which decision? | Where to look |
|---|---|
| What problem is worth solving? | [Product requirements](product/PRD.md), [scope](product/MVP_SCOPE.md), [personas](product/PERSONAS.md) |
| What happens on a hard day? | [Journeys](product/USER_FLOWS.md), [behavior](product/FEATURE_REQUIREMENTS.md), [acceptance tests](product/ACCEPTANCE_CRITERIA.md) |
| What should it feel like? | [Design brief](design/DESIGN_BRIEF.md), [screens](design/SCREEN_SPECIFICATIONS.md), [prototype](design/PROTOTYPE_REQUIREMENTS.md) |
| Which module owns what? | [Architecture](architecture/ARCHITECTURE.md), [rules](architecture/RULES_ENGINE.md), [data](architecture/DATABASE.md) |
| How is personal information protected? | [Privacy](privacy/PRIVACY_REQUIREMENTS.md), [safety](privacy/SAFETY_GUIDELINES.md), [security](architecture/SECURITY.md) |
| What text comes with the app? | [Editorial guidance](content/CONTENT_GUIDELINES.md), [sources](content/RESEARCH_REFERENCES.md), [42 optional check-ins](content/CHECK_INS.md), [five templates](content/JOURNAL_TEMPLATES.json), nine JSON catalogs |
| How do we build and test? | [Delivery plan](development/IMPLEMENTATION_PLAN.md), [development workflow](development/WORKFLOW.md), [backlog](development/BACKLOG.md), [roadmap](product/ROADMAP.md) |
| What evidence is needed for a pilot? | [Test coverage](development/TESTING_STRATEGY.md#engineering-coverage-map) and [release decision](development/DEFINITION_OF_DONE.md) |

The current baseline and linked contracts define MVP scope. Sample copy, data fields, rule thresholds, design tokens and engineering boundaries are proposals to test. These are design artifacts. No app, clinical evaluation or device test is included. Review the interactive prototype alongside the acceptance criteria.
