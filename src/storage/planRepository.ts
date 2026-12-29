import type { SQLiteDatabase } from "expo-sqlite";
import * as Crypto from "expo-crypto";
import { localClock } from "../features/today/rules";
import { getPractice } from "../features/practices/catalog";
import {
  addPlanDays,
  cleanPlanDraft,
  localPlanInstant,
  planWeekday,
  requirePlanDay,
  weekdayMask,
  weekdaysFromMask,
} from "../features/plans/rules";
import type {
  PlanDay,
  PlanDraft,
  PlanItem,
  PlanOutcome,
  TodayPlans,
} from "../features/plans/types";
import { withProtectedDatabase } from "./database";
import {
  effectiveDay,
  materialize,
  occurrenceRef,
  sourceForDay,
  type VersionRow,
} from "./planSeries";
import { planReminderIntent } from "../features/reminders/planReminder";
import {
  eligiblePlanSnooze,
  isReminderPaused,
  reminderRefsForPlan,
  reminderSafeMutation,
  writeReminderIntent,
} from "../runtime/reminders/reminderCoordinator";
import { linkNotePlanInTransaction, requireLinkableNote } from "./noteLinks";

interface ItemRow {
  id: string;
  plan_id: string;
  source_day: string | null;
  source_key: string;
  due_day: string | null;
  due_minute: number | null;
  outcome: PlanOutcome | null;
  revision: number;
  creation_order: number;
  title: string;
  weekdays: number;
  promise: number;
  practice_id: string | null;
  reminder_minute: number | null;
  reminder_offset_minutes: number | null;
  recurring: number;
  overridden: number;
  fixed_ms: number | null;
  zone: string | null;
  reminder_active: number;
  reminder_review_required: number;
  snooze_ms: number | null;
}

const ITEM_SELECT = `
  SELECT o.id, o.plan_id, o.source_day, o.source_key, o.due_day, o.due_minute,
    o.outcome, p.revision, p.creation_order,
    CASE WHEN x.occurrence_id IS NULL THEN v.title ELSE x.title END AS title,
    CASE WHEN x.occurrence_id IS NULL THEN v.weekdays ELSE x.weekdays END AS weekdays,
    CASE WHEN x.occurrence_id IS NULL THEN v.promise ELSE x.promise END AS promise,
    CASE WHEN x.occurrence_id IS NULL THEN v.practice_id ELSE x.practice_id END AS practice_id,
    CASE WHEN x.occurrence_id IS NULL THEN v.reminder_minute ELSE x.reminder_minute END AS reminder_minute,
    CASE WHEN x.occurrence_id IS NULL THEN v.reminder_offset_minutes ELSE x.reminder_offset_minutes END AS reminder_offset_minutes,
    v.weekdays AS recurring, CASE WHEN x.occurrence_id IS NULL THEN 0 ELSE 1 END AS overridden,
    CASE WHEN x.occurrence_id IS NULL THEN v.fixed_ms ELSE x.fixed_ms END AS fixed_ms,
    CASE WHEN x.occurrence_id IS NULL THEN v.zone ELSE x.zone END AS zone,
    CASE WHEN x.occurrence_id IS NULL THEN v.reminder_active ELSE x.reminder_active END AS reminder_active,
    COALESCE(c.snooze_ms, r.snooze_ms) AS snooze_ms,
    CASE WHEN COALESCE(c.review_required, 0) = 1 THEN 1
      WHEN x.occurrence_id IS NULL THEN v.reminder_review_required ELSE x.reminder_review_required END AS reminder_review_required
  FROM plan_occurrences o
  JOIN plans p ON p.id = o.plan_id
  JOIN plan_versions v ON v.id = o.version_id AND v.plan_id = o.plan_id
  LEFT JOIN plan_occurrence_overrides x ON x.occurrence_id = o.id
  LEFT JOIN plan_reminder_intents r ON r.ref = o.id
  LEFT JOIN plan_reminder_choices c ON c.ref = o.id
`;

function toItem(row: ItemRow): PlanItem {
  const item: PlanItem = {
    planId: row.plan_id,
    creationOrder: row.creation_order,
    ref: row.id,
    sourceDay: row.source_day,
    revision: row.revision,
    outcome: row.outcome,
    title: row.title,
    day: row.due_day,
    time: row.due_minute,
    weekdays: weekdaysFromMask(row.weekdays),
    promise: row.promise === 1,
    ...(row.practice_id == null ? {} : { practiceId: row.practice_id }),
    reminderTime: row.reminder_minute,
    ...(row.reminder_offset_minutes === null
      ? {}
      : { reminderOffsetMinutes: row.reminder_offset_minutes }),
  };
  if (row.fixed_ms !== null && row.zone !== null) {
    item.fixedInstant = row.fixed_ms;
    item.fixedZone = row.zone;
  }
  if (row.reminder_active && row.reminder_review_required)
    item.reminderReviewRequired = true;
  if (row.snooze_ms !== null) item.reminderSnoozeInstant = row.snooze_ms;
  if (
    row.recurring &&
    !row.overridden &&
    item.day &&
    item.time !== null &&
    localPlanInstant(item.day, item.time) === null
  )
    item.timeNeedsReview = true;
  return item;
}

async function getRow(
  db: SQLiteDatabase,
  ref: string,
): Promise<ItemRow | null> {
  return db.getFirstAsync<ItemRow>(ITEM_SELECT + " WHERE o.id = ?", ref);
}

async function requireItem(db: SQLiteDatabase, ref: string): Promise<PlanItem> {
  const row = await getRow(db, ref);
  if (!row) throw new Error("Plan occurrence not found");
  return toItem(row);
}

// Linking never activates a practice or changes a reminder. Existing links
// may be preserved while paused, but a new connection link requires access.
async function requireAvailablePracticeLink(
  db: SQLiteDatabase,
  practiceId: string | null | undefined,
  previousId: string | null | undefined,
): Promise<void> {
  if (!practiceId || practiceId === previousId) return;
  const practice = getPractice(practiceId);
  if (!practice) throw new Error("Practice unavailable");
  if (
    practice.scope === "connection" &&
    (await isReminderPaused(db, Date.now(), "contact"))
  )
    throw new Error("Practice unavailable during pause");
}

async function addVersion(
  db: SQLiteDatabase,
  planId: string,
  draft: PlanDraft,
  sourceStart: string | null,
  skipFirst: boolean,
  includeStart = false,
  fixedDeadline?: { instant: number; zone: string },
  reminderActive = false,
  reviewRequired = false,
): Promise<VersionRow> {
  const id = Crypto.randomUUID();
  const fixed =
    !draft.weekdays.length && draft.day && draft.time !== null
      ? (fixedDeadline?.instant ?? localPlanInstant(draft.day, draft.time))
      : null;
  const zone =
    fixed === null
      ? null
      : (fixedDeadline?.zone ?? localClock(new Date(fixed)).zone);
  let cursor: string | null = null;
  if (draft.promise && draft.weekdays.length && sourceStart)
    cursor = skipFirst ? addPlanDays(sourceStart, 1) : sourceStart;
  await db.runAsync(
    `INSERT INTO plan_versions
     (id, plan_id, source_start, active, skip_first, include_start, anchor_day, title,
      due_minute, weekdays, promise, reminder_minute, reminder_offset_minutes, fixed_ms, zone, next_source_day, reminder_active, practice_id, reminder_review_required)
     VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    planId,
    sourceStart,
    skipFirst ? 1 : 0,
    includeStart ? 1 : 0,
    draft.day,
    draft.title,
    draft.time,
    weekdayMask(draft.weekdays),
    draft.promise ? 1 : 0,
    draft.reminderTime,
    draft.reminderOffsetMinutes ?? null,
    fixed,
    zone,
    cursor,
    reminderActive ? 1 : 0,
    draft.practiceId ?? null,
    reviewRequired ? 1 : 0,
  );
  const row = await db.getFirstAsync<VersionRow>(
    "SELECT * FROM plan_versions WHERE id = ?",
    id,
  );
  if (!row) throw new Error("Plan version unavailable");
  return row;
}

async function saveOverride(
  db: SQLiteDatabase,
  ref: string,
  draft: PlanDraft,
  fixedDeadline?: { instant: number; zone: string },
  reminderActive = false,
  reviewRequired = false,
): Promise<void> {
  const fixed =
    draft.day && draft.time !== null
      ? (fixedDeadline?.instant ?? localPlanInstant(draft.day, draft.time))
      : null;
  const zone =
    fixed === null
      ? null
      : (fixedDeadline?.zone ?? localClock(new Date(fixed)).zone);
  await db.runAsync(
    `INSERT OR REPLACE INTO plan_occurrence_overrides
     (occurrence_id, day, title, due_minute, weekdays, promise, reminder_minute, reminder_offset_minutes, fixed_ms, zone, reminder_active, practice_id, reminder_review_required)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ref,
    draft.day,
    draft.title,
    draft.time,
    weekdayMask(draft.weekdays),
    draft.promise ? 1 : 0,
    draft.reminderTime,
    draft.reminderOffsetMinutes ?? null,
    fixed,
    zone,
    reminderActive ? 1 : 0,
    draft.practiceId ?? null,
    reviewRequired ? 1 : 0,
  );
  await db.runAsync(
    "UPDATE plan_occurrences SET due_day = ?, due_minute = ?, addressed = 1 WHERE id = ?",
    draft.day,
    draft.time,
    ref,
  );
}

type CommandKind = "create" | "edit" | "outcome";

async function fingerprint(value: unknown): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    JSON.stringify(value),
  );
}

async function priorCommand(
  db: SQLiteDatabase,
  intentId: string,
  kind: CommandKind,
  signature: string,
): Promise<string | null> {
  if (typeof intentId !== "string" || !intentId.length || intentId.length > 200)
    throw new Error("Invalid plan intent");
  const prior = await db.getFirstAsync<{
    kind: CommandKind;
    fingerprint: string;
    result_ref: string;
  }>(
    "SELECT kind, fingerprint, result_ref FROM applied_plan_commands WHERE id = ?",
    intentId,
  );
  if (!prior) return null;
  if (prior.kind !== kind || prior.fingerprint !== signature)
    throw new Error("Plan intent already used");
  return prior.result_ref;
}

async function receipt(
  db: SQLiteDatabase,
  intentId: string,
  kind: CommandKind,
  signature: string,
  ref: string,
): Promise<void> {
  await db.runAsync(
    "INSERT INTO applied_plan_commands (id, kind, fingerprint, result_ref, committed_ms) VALUES (?, ?, ?, ?, ?)",
    intentId,
    kind,
    signature,
    ref,
    Date.now(),
  );
}

async function transaction<T>(
  db: SQLiteDatabase,
  operation: () => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  await db.withTransactionAsync(async () => {
    result = await operation();
  });
  if (result === undefined) throw new Error("Plan transaction unavailable");
  return result;
}

function reminderTransaction(db: SQLiteDatabase, targets: readonly string[]) {
  return (operation: () => Promise<PlanItem>) =>
    reminderSafeMutation(
      db,
      () => transaction(db, operation),
      targets,
      (item) => [item.ref],
    );
}

async function checkRevision(
  db: SQLiteDatabase,
  ref: string,
  revision: number,
): Promise<PlanItem> {
  const item = await requireItem(db, ref);
  if (!Number.isSafeInteger(revision) || item.revision !== revision)
    throw new Error("Plan changed. Reload before editing.");
  if (item.outcome !== null) throw new Error("Plan outcome already recorded");
  return item;
}

async function bump(db: SQLiteDatabase, planId: string): Promise<void> {
  await db.runAsync(
    "UPDATE plans SET revision = revision + 1, updated_ms = ? WHERE id = ?",
    Date.now(),
    planId,
  );
}

export function createPlan(
  draft: PlanDraft,
  intentId: string,
  sourceNoteId?: string,
  activateReminder = false,
): Promise<PlanItem> {
  return withProtectedDatabase(async (db) => {
    const clean = cleanPlanDraft(draft);
    // Preserve the original fingerprint for all pre-existing, unlinked retries.
    const signature = await fingerprint(
      activateReminder
        ? [clean, { sourceNoteId, activateReminder: true }]
        : sourceNoteId === undefined
          ? clean
          : [clean, { sourceNoteId }],
    );
    const save = reminderTransaction(db, []);
    return save(async () => {
      const prior = await priorCommand(db, intentId, "create", signature);
      if (prior) return requireItem(db, prior);
      await requireAvailablePracticeLink(db, clean.practiceId, null);
      if (sourceNoteId !== undefined)
        await requireLinkableNote(db, sourceNoteId);
      const planId = Crypto.randomUUID();
      const now = Date.now();
      await db.runAsync(
        `INSERT INTO plans (id, creation_order, created_ms, updated_ms, revision)
         SELECT ?, COALESCE(MAX(creation_order), 0) + 1, ?, ?, 1 FROM plans`,
        planId,
        now,
        now,
      );
      const version = await addVersion(
        db,
        planId,
        clean,
        clean.day,
        false,
        false,
        undefined,
        activateReminder &&
          (clean.reminderTime !== null ||
            clean.reminderOffsetMinutes !== undefined),
      );
      let firstDay = clean.day;
      if (firstDay && clean.weekdays.length) {
        while (!clean.weekdays.includes(planWeekday(firstDay)))
          firstDay = addPlanDays(firstDay, 1);
      }
      const ref = occurrenceRef(planId, firstDay);
      if (firstDay) {
        await materialize(db, version, firstDay);
      } else {
        await db.runAsync(
          `INSERT INTO plan_occurrences
           (id, plan_id, version_id, source_day, source_key, due_day, due_minute)
           VALUES (?, ?, ?, NULL, 'later', NULL, NULL)`,
          ref,
          planId,
          version.id,
        );
      }
      if (sourceNoteId !== undefined)
        await linkNotePlanInTransaction(db, sourceNoteId, planId, now);
      await receipt(db, intentId, "create", signature, ref);
      const item = await requireItem(db, ref);
      if (
        activateReminder &&
        !item.weekdays.length &&
        (item.reminderTime !== null || item.reminderOffsetMinutes !== undefined)
      )
        await writeReminderIntent(db, planReminderIntent(item), ref);
      return item;
    });
  });
}

export function editPlan(
  ref: string,
  draft: PlanDraft,
  scope: "this" | "future",
  expectedRevision: number,
  intentId: string,
  activateReminder = false,
): Promise<PlanItem> {
  return withProtectedDatabase(async (db) => {
    // Historical IDs may be retained on edit. The transaction below checks
    // them against the existing snapshot before accepting an unknown ID.
    const clean = cleanPlanDraft(draft, true, true, true);
    if (scope !== "this" && scope !== "future")
      throw new Error("Invalid edit scope");
    const signature = await fingerprint(
      activateReminder
        ? [ref, clean, scope, expectedRevision, { activateReminder: true }]
        : [ref, clean, scope, expectedRevision],
    );
    const targets =
      scope === "future" || clean.weekdays.length
        ? await reminderRefsForPlan(db, ref)
        : [ref];
    const save = reminderTransaction(db, targets);
    return save(async () => {
      const prior = await priorCommand(db, intentId, "edit", signature);
      if (prior) return requireItem(db, prior);
      const item = await checkRevision(db, ref, expectedRevision);
      const previousIntent = await db.getFirstAsync<{
        trigger_ms: number;
        expires_ms: number;
        zone: string;
      }>(
        "SELECT trigger_ms, expires_ms, zone FROM plan_reminder_intents WHERE ref = ?",
        ref,
      );
      const fixedDeadline =
        item.fixedInstant !== undefined &&
        item.fixedZone &&
        clean.day === item.day &&
        clean.time === item.time &&
        (!clean.weekdays.length || scope === "this")
          ? { instant: item.fixedInstant, zone: item.fixedZone }
          : undefined;
      cleanPlanDraft(
        clean,
        !!fixedDeadline,
        clean.day === item.day && clean.reminderTime === item.reminderTime,
        true,
      );
      const currentRow = await getRow(db, ref);
      const seriesFlag = await db.getFirstAsync<{
        reminder_active: number;
        practice_id: string | null;
        reminder_review_required: number;
      }>(
        "SELECT v.reminder_active, v.practice_id, v.reminder_review_required FROM plan_occurrences o JOIN plan_versions v ON v.id = o.version_id WHERE o.id = ?",
        ref,
      );
      const hasPreference =
        clean.reminderTime !== null ||
        clean.reminderOffsetMinutes !== undefined;
      const thisActive =
        hasPreference &&
        (activateReminder ||
          currentRow?.reminder_active === 1 ||
          !!previousIntent);
      const futureActive =
        hasPreference &&
        (activateReminder ||
          (item.weekdays.length
            ? seriesFlag?.reminder_active === 1
            : !!previousIntent || currentRow?.reminder_active === 1));
      const sameDays =
        weekdayMask(item.weekdays) === weekdayMask(clean.weekdays);
      // A one-time plan can be converted to a series in a single edit.
      const future =
        scope === "future" ||
        (!item.weekdays.length && clean.weekdays.length > 0);
      const retainedHistoricalId =
        clean.practiceId === currentRow?.practice_id &&
        !!clean.practiceId &&
        !getPractice(clean.practiceId);
      await requireAvailablePracticeLink(
        db,
        clean.practiceId,
        retainedHistoricalId
          ? currentRow?.practice_id
          : future
            ? seriesFlag?.practice_id
            : currentRow?.practice_id,
      );
      if (!future) {
        if (!sameDays && clean.day !== null)
          throw new Error("Repeat days require a future edit");
        await saveOverride(
          db,
          ref,
          {
            ...clean,
            weekdays: clean.day ? item.weekdays : [],
          },
          fixedDeadline,
          thisActive,
          !activateReminder && !!currentRow?.reminder_review_required,
        );
      } else {
        // A formerly undated plan keeps its original Later reference even after
        // becoming a series. Its version retains the series-order boundary.
        const original = await db.getFirstAsync<{
          source_start: string | null;
        }>(
          "SELECT v.source_start FROM plan_occurrences o JOIN plan_versions v ON v.id = o.version_id WHERE o.id = ?",
          ref,
        );
        const boundary = item.sourceDay ?? original?.source_start ?? clean.day;
        // Inactive versions remain available to addressed occurrences.
        const versions = await db.getAllAsync<VersionRow>(
          "SELECT * FROM plan_versions WHERE plan_id = ? AND active = 1 ORDER BY source_start",
          item.planId,
        );
        for (const v of versions) {
          if (
            boundary === null ||
            v.source_start === null ||
            v.source_start >= boundary
          ) {
            await db.runAsync(
              "UPDATE plan_versions SET active = 0, next_source_day = NULL WHERE id = ?",
              v.id,
            );
          } else if (v.source_end === null || v.source_end > boundary) {
            await db.runAsync(
              `UPDATE plan_versions SET source_end = ?,
               next_source_day = CASE WHEN next_source_day >= ? THEN NULL ELSE next_source_day END
               WHERE id = ?`,
              boundary,
              boundary,
              v.id,
            );
          }
        }
        // Preserve explicit exceptions and outcomes, including ones beyond this pivot.
        if (boundary) {
          await db.runAsync(
            `DELETE FROM plan_occurrences WHERE plan_id = ? AND source_day >= ?
             AND id <> ? AND outcome IS NULL AND addressed = 0
             AND id NOT IN (SELECT result_ref FROM applied_plan_commands)`,
            item.planId,
            boundary,
            ref,
          );
        }
        const version = await addVersion(
          db,
          item.planId,
          clean,
          boundary,
          item.sourceDay === null && boundary !== null,
          true,
          fixedDeadline,
          futureActive,
          !activateReminder && !!seriesFlag?.reminder_review_required,
        );
        await db.runAsync(
          "DELETE FROM plan_occurrence_overrides WHERE occurrence_id = ?",
          ref,
        );
        await db.runAsync(
          `UPDATE plan_occurrences SET version_id = ?, due_day = ?, due_minute = ?, addressed = 1 WHERE id = ?`,
          version.id,
          clean.day,
          clean.time,
          ref,
        );
      }
      await bump(db, item.planId);
      const updated = await requireItem(db, ref);
      // Deleted untouched occurrences cascade their intents. Explicit exceptions
      // retain their own alerts and snoozes across a series edit.
      if (activateReminder) {
        await db.runAsync(
          "UPDATE plan_reminder_choices SET review_required = 0 WHERE ref = ?",
          ref,
        );
      }
      const active = future ? futureActive : thisActive;
      const unchanged =
        !!previousIntent &&
        !activateReminder &&
        updated.day === item.day &&
        updated.reminderTime === item.reminderTime &&
        updated.reminderOffsetMinutes === item.reminderOffsetMinutes &&
        (updated.reminderOffsetMinutes === undefined ||
          updated.time === item.time);
      if (!active || !updated.day || !hasPreference) {
        await writeReminderIntent(db, null, ref);
      } else if (!unchanged) {
        await writeReminderIntent(
          db,
          updated.weekdays.length ? null : planReminderIntent(updated),
          ref,
        );
      }
      await receipt(db, intentId, "edit", signature, ref);
      return updated;
    });
  });
}

export function recordPlanOutcome(
  ref: string,
  outcome: PlanOutcome,
  expectedRevision: number,
  intentId: string,
): Promise<PlanItem> {
  return withProtectedDatabase(async (db) => {
    if (!["kept", "changed", "missed", "cancelled"].includes(outcome))
      throw new Error("Invalid plan outcome");
    const signature = await fingerprint([ref, outcome, expectedRevision]);
    const save = reminderTransaction(db, [ref]);
    return save(async () => {
      const prior = await priorCommand(db, intentId, "outcome", signature);
      if (prior) return requireItem(db, prior);
      const item = await checkRevision(db, ref, expectedRevision);
      await db.runAsync(
        "UPDATE plan_occurrences SET outcome = ?, outcome_ms = ?, addressed = 1 WHERE id = ?",
        outcome,
        Date.now(),
        ref,
      );
      await bump(db, item.planId);
      await writeReminderIntent(db, null, ref);
      await receipt(db, intentId, "outcome", signature, ref);
      return requireItem(db, ref);
    });
  });
}

export function canSnoozePlanReminder(ref: string): Promise<boolean> {
  return withProtectedDatabase(
    async (db) => (await eligiblePlanSnooze(db, ref)) !== null,
  );
}

/**
 * Move just this occurrence's alert. The command receipt makes retries
 * idempotent and the plan revision rejects an obsolete detail view.
 */
export function snoozePlanReminder(
  ref: string,
  expectedRevision: number,
  intentId: string,
): Promise<PlanItem> {
  return withProtectedDatabase(async (db) => {
    if (
      typeof intentId !== "string" ||
      !intentId.length ||
      intentId.length > 200
    )
      throw new Error("Invalid snooze intent");
    const prior = await db.getFirstAsync<{
      ref: string;
      expected_revision: number;
    }>(
      "SELECT ref, expected_revision FROM applied_reminder_snoozes WHERE id = ?",
      intentId,
    );
    if (prior) {
      if (prior.ref !== ref || prior.expected_revision !== expectedRevision)
        throw new Error("Snooze intent already used");
      return requireItem(db, ref);
    }
    const other = await db.getFirstAsync(
      "SELECT id FROM applied_plan_commands WHERE id = ?",
      intentId,
    );
    if (other) throw new Error("Plan intent already used");
    await checkRevision(db, ref, expectedRevision);
    const next = await eligiblePlanSnooze(db, ref);
    if (next === null) throw new Error("Reminder cannot be snoozed");
    const save = reminderTransaction(db, [ref]);
    return save(async () => {
      const item = await checkRevision(db, ref, expectedRevision);
      const intent = await db.getFirstAsync<{ expires_ms: number }>(
        "SELECT expires_ms FROM plan_reminder_intents WHERE ref = ?",
        ref,
      );
      if (
        !intent ||
        next >= intent.expires_ms ||
        Date.now() >= next ||
        (await isReminderPaused(db, Date.now())) ||
        (await isReminderPaused(db, next))
      )
        throw new Error("Reminder cannot be snoozed");
      await db.runAsync(
        "UPDATE plan_reminder_intents SET snooze_ms = ? WHERE ref = ?",
        next,
        ref,
      );
      await db.runAsync(
        "INSERT OR REPLACE INTO plan_reminder_choices (ref, snooze_ms, review_required) VALUES (?, ?, 0)",
        ref,
        next,
      );
      await bump(db, item.planId);
      await db.runAsync(
        "INSERT INTO applied_reminder_snoozes (id, ref, expected_revision, snooze_ms, committed_ms) VALUES (?, ?, ?, ?, ?)",
        intentId,
        ref,
        expectedRevision,
        next,
        Date.now(),
      );
      return requireItem(db, ref);
    });
  });
}

const CATCH_UP_DAYS_PER_BATCH = 90;
const CATCH_UP_BATCHES_PER_READ = 12;

async function activeVersions(db: SQLiteDatabase): Promise<VersionRow[]> {
  return db.getAllAsync<VersionRow>(
    "SELECT * FROM plan_versions WHERE active = 1 ORDER BY plan_id, source_start, id",
  );
}

function cursorIsDue(version: VersionRow, today: string): boolean {
  const cursor = version.next_source_day;
  return !!(
    cursor &&
    version.source_start &&
    version.anchor_day &&
    (!version.source_end || cursor < version.source_end) &&
    effectiveDay(version, cursor) <= today
  );
}

async function catchUpPromises(
  db: SQLiteDatabase,
  today: string,
): Promise<boolean> {
  for (let batch = 0; batch < CATCH_UP_BATCHES_PER_READ; batch++) {
    const versions = (await activeVersions(db)).filter((v) =>
      cursorIsDue(v, today),
    );
    if (!versions.length) return false;
    await transaction(db, async () => {
      let remaining = CATCH_UP_DAYS_PER_BATCH;
      for (const version of versions) {
        let cursor = version.next_source_day;
        while (
          cursor &&
          remaining > 0 &&
          (!version.source_end || cursor < version.source_end) &&
          effectiveDay(version, cursor) <= today
        ) {
          const day = effectiveDay(version, cursor);
          if (sourceForDay(version, day) === cursor)
            await materialize(db, version, cursor);
          cursor = addPlanDays(cursor, 1);
          remaining--;
        }
        if (cursor && version.source_end && cursor >= version.source_end)
          cursor = null;
        await db.runAsync(
          "UPDATE plan_versions SET next_source_day = ? WHERE id = ?",
          cursor,
          version.id,
        );
        if (!remaining) break;
      }
      return true;
    });
  }
  return (await activeVersions(db)).some((v) => cursorIsDue(v, today));
}

async function materializeDay(
  db: SQLiteDatabase,
  versions: VersionRow[],
  day: string,
  today: string,
): Promise<void> {
  for (const version of versions) {
    // Ordinary repeating actions have no automatic historical backlog.
    if (version.weekdays && !version.promise && day < today) continue;
    const source = sourceForDay(version, day);
    if (source) await materialize(db, version, source);
  }
}

function sortItems(rows: ItemRow[]): PlanItem[] {
  return rows
    .sort(
      (a, b) =>
        (a.due_day ?? "").localeCompare(b.due_day ?? "") ||
        (a.due_minute ?? 1440) - (b.due_minute ?? 1440) ||
        b.promise - a.promise ||
        a.creation_order - b.creation_order ||
        a.id.localeCompare(b.id),
    )
    .map(toItem);
}

async function routineItems(
  db: SQLiteDatabase,
  versions: VersionRow[],
  today: string,
): Promise<PlanItem[]> {
  const best = new Map<string, PlanItem>();
  for (const version of versions) {
    if (!version.weekdays || !version.anchor_day || !version.source_start)
      continue;
    const start = version.anchor_day > today ? version.anchor_day : today;
    // A completed or moved slot can require searching the following week.
    // Each skipped candidate must already be an explicit, materialized occurrence.
    let day = start;
    for (let scanned = 0; scanned < 366; scanned++, day = addPlanDays(day, 1)) {
      const nearest = best.get(version.plan_id);
      if (nearest?.day && day > nearest.day) break;
      const source = sourceForDay(version, day);
      if (!source) {
        if (
          version.source_end &&
          day >= effectiveDay(version, version.source_end)
        )
          break;
        continue;
      }
      await materialize(db, version, source);
      const row = await getRow(db, occurrenceRef(version.plan_id, source));
      if (!row) throw new Error("Plan occurrence unavailable");
      const item = toItem(row);
      if (item.outcome || !item.day || item.day < today) continue;
      const previous = best.get(item.planId);
      if (
        !previous ||
        item.day < (previous.day ?? "9999") ||
        (item.day === previous.day && item.ref < previous.ref)
      )
        best.set(item.planId, item);
      // A moved occurrence may be farther away than the next regular slot.
      if (item.day <= day) break;
    }
  }
  return [...best.values()].sort(
    (a, b) =>
      (a.day ?? "").localeCompare(b.day ?? "") || a.ref.localeCompare(b.ref),
  );
}

export function readPlanOccurrence(ref: string): Promise<PlanItem | null> {
  return withProtectedDatabase(async (db) => {
    const row = await getRow(db, ref);
    return row ? toItem(row) : null;
  });
}

async function readDayRecords(
  db: SQLiteDatabase,
  day: string,
  today: string,
  includeLibrary: boolean,
): Promise<PlanDay> {
  const catchUpPending = await catchUpPromises(db, today);
  return transaction(db, async () => {
    const versions = await activeVersions(db);
    await materializeDay(db, versions, day, today);
    // Routine management can materialize a future occurrence. Today has no
    // need for that work or for undated plans.
    const routines = includeLibrary
      ? await routineItems(db, versions, today)
      : [];
    const items = await db.getAllAsync<ItemRow>(
      ITEM_SELECT + " WHERE o.due_day = ?",
      day,
    );
    const later = includeLibrary
      ? await db.getAllAsync<ItemRow>(ITEM_SELECT + " WHERE o.due_day IS NULL")
      : [];
    const cutoff = day < today ? day : today;
    const earlier = await db.getAllAsync<ItemRow>(
      ITEM_SELECT +
        ` WHERE o.due_day < ? AND o.outcome IS NULL AND
          (CASE WHEN x.occurrence_id IS NULL THEN v.promise ELSE x.promise END = 1${includeLibrary ? " OR v.weekdays = 0" : ""})`,
      cutoff,
    );
    return {
      items: sortItems(items),
      later: sortItems(later),
      earlierOpen: sortItems(earlier),
      routines,
      ...(catchUpPending ? { catchUpPending: true } : {}),
    };
  });
}

export function readPlanDay(day: string): Promise<PlanDay> {
  return withProtectedDatabase(async (db) => {
    requirePlanDay(day);
    return readDayRecords(db, day, localClock(new Date()).day, true);
  });
}

export function readTodayPlans(day: string): Promise<TodayPlans> {
  return withProtectedDatabase(async (db) => {
    requirePlanDay(day);
    const today = localClock(new Date()).day;
    // A request queued before midnight must not materialize a future or stale
    // day after the local calendar has changed.
    if (day !== today) throw new Error("Plan day changed. Reload Today.");
    const { items, earlierOpen, catchUpPending } = await readDayRecords(
      db,
      day,
      today,
      false,
    );
    return {
      items,
      earlierOpen,
      ...(catchUpPending ? { catchUpPending: true } : {}),
    };
  });
}
