import type { SQLiteDatabase } from "expo-sqlite";
import { addPlanDays } from "../features/plans/rules";
import { localClock } from "../features/today/rules";
import { occurrenceReminderIntent } from "../features/reminders/planReminder";
import {
  materialize,
  occurrenceRef,
  sourceForDay,
  type VersionRow,
} from "./planSeries";

/** Proposed pilot coverage, measured in local calendar dates. */
export const PLAN_REMINDER_COVERAGE_DAYS = 30;

interface Candidate {
  ref: string;
  day: string | null;
  time: number | null;
  reminder_minute: number | null;
  reminder_offset_minutes: number | null;
  fixed_ms: number | null;
  reminder_active: number;
  outcome: string | null;
  snooze_ms: number | null;
}

/**
 * Materialize only the next alert window. A relative alert can precede its
 * due date by up to 52 weeks, so scan the corresponding due-date window.
 * Existing overrides and intents are authoritative and never overwritten.
 * Called on the serialized database queue, outside a domain transaction.
 */
export async function expandPlanReminders(
  db: SQLiteDatabase,
  now: number,
  planIds: "all" | readonly string[],
): Promise<string[]> {
  if (planIds !== "all" && !planIds.length) return [];
  const today = localClock(new Date(now)).day;
  const endDay = addPlanDays(today, PLAN_REMINDER_COVERAGE_DAYS);
  const end = new Date(endDay + "T00:00:00").getTime();
  const groups: (string[] | null)[] =
    planIds === "all"
      ? [null]
      : Array.from({ length: Math.ceil(planIds.length / 200) }, (_, i) =>
          planIds.slice(i * 200, (i + 1) * 200),
        );
  const inserted: string[] = [];
  for (const ids of groups) {
    const condition = ids
      ? ` AND plan_id IN (${ids.map(() => "?").join(",")})`
      : "";
    const versions = await db.getAllAsync<VersionRow>(
      `SELECT * FROM plan_versions WHERE active = 1 AND reminder_active = 1 AND reminder_review_required = 0
       AND weekdays <> 0 AND (reminder_minute IS NOT NULL OR reminder_offset_minutes IS NOT NULL)${condition}`,
      ...(ids ?? []),
    );
    const candidates = new Set<string>();
    // Keep explicit exceptions even when their version is no longer active.
    const overrideCondition = ids
      ? ` AND o.plan_id IN (${ids.map(() => "?").join(",")})`
      : "";
    const overrides = await db.getAllAsync<{ ref: string }>(
      `SELECT o.id AS ref FROM plan_occurrence_overrides x
       JOIN plan_occurrences o ON o.id = x.occurrence_id
       WHERE x.reminder_active = 1 AND x.reminder_review_required = 0 AND o.outcome IS NULL
       AND o.due_day BETWEEN ? AND ?${overrideCondition}`,
      addPlanDays(today, -2),
      addPlanDays(endDay, 366),
      ...(ids ?? []),
    );
    for (const override of overrides) candidates.add(override.ref);
    const savedSnoozes = await db.getAllAsync<{ ref: string }>(
      `SELECT c.ref FROM plan_reminder_choices c JOIN plan_occurrences o ON o.id = c.ref
       WHERE c.review_required = 0 AND c.snooze_ms > ?${overrideCondition}`,
      now,
      ...(ids ?? []),
    );
    for (const choice of savedSnoozes) candidates.add(choice.ref);
    for (const version of versions) {
      const offset = version.reminder_offset_minutes ?? 0;
      // A DST offset change can shift the local date by an extra day.
      const first = addPlanDays(today, Math.floor(offset / 1440) - 2);
      const days = PLAN_REMINDER_COVERAGE_DAYS + 5;
      for (let i = 0; i < days; i++) {
        const day = addPlanDays(first, i);
        const source = sourceForDay(version, day);
        if (!source) continue;
        // Avoid materializing dates whose alert is outside the window.
        const ref = occurrenceRef(version.plan_id, source);
        const intent = occurrenceReminderIntent({
          ref,
          day,
          time: version.due_minute,
          reminderTime: version.reminder_minute,
          ...(version.reminder_offset_minutes === null
            ? {}
            : { reminderOffsetMinutes: version.reminder_offset_minutes }),
        });
        if (!intent || intent.trigger <= now || intent.trigger >= end) continue;
        await materialize(db, version, source);
        candidates.add(ref);
      }
    }
    const refs = [...candidates];
    for (let i = 0; i < refs.length; i += 200) {
      const batch = refs.slice(i, i + 200);
      const rows = await db.getAllAsync<Candidate>(
        `SELECT o.id AS ref, o.due_day AS day, o.due_minute AS time, o.outcome,
         CASE WHEN x.occurrence_id IS NULL THEN v.reminder_minute ELSE x.reminder_minute END AS reminder_minute,
         CASE WHEN x.occurrence_id IS NULL THEN v.reminder_offset_minutes ELSE x.reminder_offset_minutes END AS reminder_offset_minutes,
         CASE WHEN x.occurrence_id IS NULL THEN v.fixed_ms ELSE x.fixed_ms END AS fixed_ms,
         CASE WHEN COALESCE(c.review_required, 0) = 1 THEN 0
           WHEN x.occurrence_id IS NULL AND v.reminder_review_required = 1 THEN 0
           WHEN x.occurrence_id IS NOT NULL AND x.reminder_review_required = 1 THEN 0
           WHEN x.occurrence_id IS NULL THEN v.reminder_active ELSE x.reminder_active END AS reminder_active,
         c.snooze_ms
         FROM plan_occurrences o JOIN plan_versions v ON v.id = o.version_id
         LEFT JOIN plan_occurrence_overrides x ON x.occurrence_id = o.id
         LEFT JOIN plan_reminder_choices c ON c.ref = o.id
         WHERE o.id IN (${batch.map(() => "?").join(",")})`,
        ...batch,
      );
      for (const row of rows) {
        if (!row.reminder_active || row.outcome !== null) continue;
        const intent = occurrenceReminderIntent({
          ref: row.ref,
          day: row.day,
          time: row.time,
          reminderTime: row.reminder_minute,
          ...(row.reminder_offset_minutes === null
            ? {}
            : { reminderOffsetMinutes: row.reminder_offset_minutes }),
          ...(row.fixed_ms === null ? {} : { fixedInstant: row.fixed_ms }),
        });
        if (!intent) continue;
        const snooze =
          row.snooze_ms !== null &&
          row.snooze_ms > intent.trigger &&
          row.snooze_ms < intent.expires
            ? row.snooze_ms
            : null;
        const effective = snooze ?? intent.trigger;
        if (effective <= now || effective >= end) continue;
        const result = await db.runAsync(
          `INSERT OR IGNORE INTO plan_reminder_intents (ref, trigger_ms, expires_ms, zone, snooze_ms)
           VALUES (?, ?, ?, ?, ?)`,
          row.ref,
          intent.trigger,
          intent.expires,
          intent.zone,
          snooze,
        );
        if (result.changes) inserted.push(row.ref);
      }
    }
  }
  return inserted;
}
