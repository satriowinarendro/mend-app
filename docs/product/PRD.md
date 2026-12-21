# Mend · product requirements

**v0.1 · MVP requirements baseline · 21 December 2026**

Start with the [decision and coverage matrix](BASELINE.md), [behavior by feature ID](FEATURE_REQUIREMENTS.md) and [acceptance criteria](ACCEPTANCE_CRITERIA.md). The first release is a free, offline Android app for one person. It requires no partner enrollment, account, network, AI or tracking.

## Purpose

Mend helps people remember what matters, practice showing up differently and learn from everyday experiences. [Q196 to Q203](../design/PRACTICES.md) define the model.

## Problem

A person can genuinely want to be more dependable and still go quiet after a draining day. They often notice the change after someone else points it out. The product should help them remember something meaningful before the moment passes, follow through on specific promises, and learn from what they voluntarily record.

## Primary outcome

A user who closes the app can name one realistic action for the current situation. On some days that action is respecting space. Success belongs to the user’s own conduct. A partner's reaction, reconciliation, forgiveness and perceived trustworthiness are outside the measurement model.

## Simplicity is a release criterion

The three tabs are Today, Plans and Notes. Add offers exactly two actions. People should understand the choice without reading a tutorial. Put weekly review under Today. Preserve richer options behind the relevant action. See [current navigation](../design/INFORMATION_ARCHITECTURE.md) for the approved model.

## Daily contract

1. Offer a useful next step immediately. Aim for under a minute on a routine day with one practice, no required typing and no logging obligation.
2. Record changing capacity in the daily journal with one tap. Keep the same concise reminder and preserve every promise. Offer private, opt-in transition reminders. See [capacity](../design/CAPACITY.md).
3. Let them leave the phone aside for meaningful interactions. Enable a short private note or reflection later.
4. A weekly review can suggest one small change with visible evidence and a choice to dismiss.

## Evaluation

During a voluntary four-week personal pilot, ask whether a cue helped someone act before going quiet, whether a due item stayed visible on a hard day and whether an interaction felt pressuring. Review examples with permission. Use timed usability tasks with fictitious data. No analytics pipeline or requirement to disclose personal notes. Stop to address exposed data, unsafe contact suggestions or silent data loss before expanding testing.


## Delivery boundary

Use the [single light design](../design/DESIGN_SYSTEM.md), [navigation](../design/INFORMATION_ARCHITECTURE.md) and [current journeys](../diagrams/End-to-end.md). Support the whole daily cycle with notification permission declined. All device data is private. Apply [safety guidance](../privacy/SAFETY_GUIDELINES.md) and [privacy requirements](../privacy/PRIVACY_REQUIREMENTS.md) throughout.

The [catalog](../content/PRACTICES.json) supplies the available behaviors and versioned questions. The [prototype](../design/Mend-Prototype.html) demonstrates interaction, including seven synthetic scenarios. Use [validation checks](../development/VALIDATION.md) to validate the Android implementation. [Future work](ROADMAP.md) is outside the MVP.
