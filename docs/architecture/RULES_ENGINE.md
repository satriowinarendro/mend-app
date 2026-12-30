# Deterministic planning

Inputs are the local day, current automatic time window, current preferences, enabled habits, unresolved commitments, explicit tags and bundled content. Output contains due items, a recommended next action, alternatives, explanation codes and desired prompt intents.

1. Apply safety, pause and space boundaries. Suppress contact suggestions and contact alerts when space is requested. Keep a neutral list of due records in the app.
2. Preserve time-sensitive commitments in due order. A reminder edit does not change a deadline.
3. Respect an explicit pause. Capacity events only update journal history and its latest display. Never pass them to the rules engine. Use the same eligible practice reminder at every level.
4. Rank eligible items by main practice, established habits, additional practices and remaining optional ideas. Deduplicate the same action. Resolve ties by saved order then stable ID.
5. Show capacity and its controls first. When due or upcoming, lead with the next group of plans, promises first. Keep My practices accessible as a compact row. Suppress any contact cue during a pause. Otherwise select one visible next step. Let the user inspect other eligible actions. Recompute on foreground, day or window change and relevant writes. Never auto-save a permanent adjustment.

## Weekly review

On request, read the latest seven local dates. Use the [review rules](../design/FOCUS_PROGRESS.md). Count one explicit answer per practice per date, independent of tap frequency. Use original journal answer labels. Keep distinct linked plan occurrences separate. Leave missing records unknown. Keep a voluntary self-assessment separate and available even with no journal or plan data.

No free-text analysis, automatic week comparisons, grades or relationship inferences. Capacity and ordinary note tags supply no practice evidence. Limit output to two observations and one optional change. Require a deliberate save before a change takes effect. The lead-time window for upcoming plans remains a prototype decision.

The current review reads one selected practice's saved answers and explicitly linked plan occurrences. Source corrections change the original week's factual view. A personal impression retains its original wording and reference range. Offer a comparison only when the preceding seven dates contain an explicit answer for that practice, or when correcting an existing comparison. Standalone impressions remain available without daily entries. History uses dated ranges and never fills gaps with misses. A timing adjustment requires a deliberate plan edit and save. The prototype's proposed timing suggestion workflow (F10b) is deferred until after personal daily use and feedback.

Today uses the same local window starts every day. Legacy office and home choices remain in stored history and backups. Only the rest flag affects current safety. Rest today and End rest for today are available in Pause reminders and preserve explicit deadlines.

The optional What next actions appear only for the current main practice when it is eligible under the current pause and rest boundaries. Historical facts and voluntary impressions remain accessible while suggestions are paused.

## Discovery

Use explicit choices and bundled mappings offline. See the [proposed ordering and fixture](../design/PRACTICES.md). Never require exposing or choosing internal category names. Preview is read-only. Starting a practice only changes the selected practice, with no automatic plan, journal answer, reminder or second suggestion for the day. Never infer situations from personal text. Use the same safety filter for optional suggestions and for examples in practice details.

## Q204 to Q210

Use locally selected discovery keys and deduplicate by practice ID across browsing groups. Search the bundled catalog. Skipping discovery has no side effects. Prefer one eligible lead plus two distinct alternatives. Filter first. The invitation example is a fixture, not a behavioral inference. Outside voluntary review never suggest replacing an active practice. Choosing to browse or change one manually is always allowed.

All 42 practices use the same optional quick reflection reader. Separate the daily proactive suggestion from every manual request. Respect pause and contact boundaries. Only a deliberate option selection creates a structured response. Skipping or cancelling does not overwrite an existing answer. Never assign points from answer position or count a private sentence as an answer.

## Daily answers and previous weeks

At most one current answer for a given practice and original journal day. The optional mixed key is a separate named outcome. Skip leaves an existing answer alone. A removal yields no answer. An out-of-set response can be reviewed without activation. Exclude inactive gaps and do not classify absence as a miss. Compute affected weekly summaries from surviving sources, separately from assessments and linked plan status. Never infer a structured result from writing or selecting a template.

## Writing suggestions

Follow [Q219 and Q220](../design/JOURNAL_MENUS.md) for separate manual routes. Use [Q228–235](../design/REFLECTION.md) for eligibility and fallback. The planning inputs above never authorize selecting a writing question from onboarding preferences, journal text, tags, plan outcomes or mood. A preview is not a response. Never use journal wording or free-text replies for ranking or counting.

## Journal projection

For [Q254 to Q262](../design/DAILY_JOURNAL.md), select the union of local dates with nonblank prose, an explicit practice answer or a saved capacity event. Deduplicate and order by original local date. Use nearest earlier and later saved dates as neighbors. Order plotted events by recorded instant then stable ID. Ignore time gaps for horizontal spacing. This read-only projection never feeds the planning engine.
