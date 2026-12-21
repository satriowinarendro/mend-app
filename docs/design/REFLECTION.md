# Reflection decisions · Q228–235

Approved for the next usability test, 21 December 2026. These decisions govern the journal, check-ins and My week. The wording remains open to testing. Earlier examples and fallback rules yield to this record.

| Decision | Approved behavior |
|---|---|
| Q228 | Keep the six optional “What would you like to improve?” choices for practice discovery. No additional user-facing category or tracking system. |
| Q229 | Onboarding preferences never select or rank writing questions. Changing them leaves the journal, practice history and current practices intact. |
| Q230 | Use the [28 revised writing questions](../content/REFLECTION_PROMPTS.json). Nine retained, fifteen revised, four replaced. |
| Q231 | Thirteen questions are eligible as defaults when they match the main practice. Fifteen require a topic or context the writer deliberately chooses. |
| Q232 | A difficult moment and A mistake I made open only at the writer’s request. All [five templates](../content/JOURNAL_TEMPLATES.json) are optional. Skip any line, stop and preserve prose. |
| Q233 | Use the [42 reviewed check-ins](../content/CHECK_INS.md) for testing. Eight retained and 34 revised. Their choices are independent of free writing. |
| Q234 | Include an optional next action in relevant templates. A cue can help the person prepare an achievable response. Creating a plan still requires deliberate confirmation. |
| Q235 | My week describes explicit observations and separates linked plan outcomes and personal impressions. No trust or relationship scores, inferred feelings, streaks, performance grades or automatic comparisons. |

## Help me write

Open the dated journal as a free editor. Never scan writing, interpret answers or infer that something difficult happened. Respect the [safety rules](../privacy/SAFETY_GUIDELINES.md) first.

| Situation | Behavior |
|---|---|
| Explicit pause | No unsolicited suggestions. A manual request can show a neutral private starter. Free writing and deliberate browsing remain available. |
| Writer explicitly opens a topic | List questions for that topic, including context-only questions. Let the writer pick. The selection applies to that browse session only. |
| Eligible match for main practice | Preview one default_eligible question in the matching internal area. Another cannot introduce a context-only question. |
| No main practice, no eligible match or no remaining default | Offer “What’s on my mind?” and keep Browse questions available. This neutral starter is editor copy outside the 28 items. |
| Writer chooses Guided writing | Preview the chosen template. Insert only on request. Removing a prompt never removes an answer. |

Example. A main practice of Check in before I say yes can lead to “Whose plans might change if I say yes?” Only a deliberate topic choice reveals “If I asked for my partner’s view, what was I still willing to change?” The presence, repair and honesty areas currently have no default question. Use the neutral starter for those areas. Never fall back to onboarding answers.

See [journal menus](JOURNAL_MENUS.md) for proposed ordering and [journal rules](DAILY_JOURNAL.md) for the separate daily limit. Rotation details and menu presentation are not decided by this approval.

## One person's observations

Quick check-in stores at most one explicit observation for a practice on each local date. On several different occasions use mixed where offered. Skip saves nothing. No occasion records absence of a relevant opportunity. Uncertainty and no answer are different. For thanks.02, “I didn’t notice one” already covers a day with no observed kindness. Omit the duplicate no-occasion option. Never infer what another person did.

Keep space.03 out of suggestions. Let the user leave any question without having to explain why. Never prompt an apology, renewed contact or a difficult template from a recorded answer. Review the [weekly examples](FOCUS_PROGRESS.md) and [migration rules](../architecture/DATABASE.md).

## Before release

Use the [test scenarios](USABILITY_TEST_PLAN.md) and [acceptance cases](../product/ACCEPTANCE_CRITERIA.md). This is a content and interaction decision. No user testing, device checks or clinical validation has been completed. [Research notes and item rationale](../content/REFLECTION_EVIDENCE.md) explain the editorial basis.
