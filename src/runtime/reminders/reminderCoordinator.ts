import type { SQLiteDatabase } from "expo-sqlite";
import {
  nextPlanSnooze,
  occurrenceReminderIntent,
  type PlanReminderIntent,
} from "../../features/reminders/planReminder";
import { addPlanDays } from "../../features/plans/rules";
import { localClock } from "../../features/today/rules";
import { withProtectedDatabase } from "../../storage/database";
import {
  expandPlanReminders,
  PLAN_REMINDER_COVERAGE_DAYS,
} from "../../storage/planReminderExpansion";
import { expandTransitionReminders } from "../../storage/transitionReminderExpansion";
import {
  expandDailyCheckIn,
  hasActivePractices,
  type DailyCheckInRow,
} from "../../storage/dailyCheckInExpansion";
import { reminders, type ScheduleResult } from "./nativeReminders";

interface IntentRow {
  ref: string;
  trigger_ms: number;
  expires_ms: number;
  zone: string;
  outcome: string | null;
  snooze_ms: number | null;
  kind: "plan" | "transition" | "daily";
}
interface PauseRow {
  scope: "contact" | "full";
  start_ms: number;
  end_ms: number | null;
}
export type DeliveryState =
  | "dormant"
  | "expired"
  | "paused"
  | "zone_changed"
  | "outside_horizon"
  | "needs_attention"
  | "scheduled";

const results = new Map<string, ScheduleResult>();

async function intents(
  db: SQLiteDatabase,
  targets: "all" | readonly string[] = "all",
  liveAfter?: number,
): Promise<IntentRow[]> {
  const select = `SELECT * FROM (
    SELECT r.ref, r.trigger_ms, r.expires_ms, r.zone, r.snooze_ms, o.outcome, 'plan' AS kind
    FROM plan_reminder_intents r JOIN plan_occurrences o ON o.id = r.ref
    JOIN plan_versions v ON v.id = o.version_id
    LEFT JOIN plan_occurrence_overrides x ON x.occurrence_id = o.id
    LEFT JOIN plan_reminder_choices c ON c.ref = o.id
    WHERE (CASE WHEN x.occurrence_id IS NULL THEN v.reminder_review_required ELSE x.reminder_review_required END) = 0
      AND COALESCE(c.review_required, 0) = 0
    UNION ALL
    SELECT ref, trigger_ms, expires_ms, zone, NULL AS snooze_ms, NULL AS outcome, 'transition' AS kind
    FROM transition_reminder_intents r JOIN transition_reminders s ON s.id = r.schedule_id
    WHERE s.enabled = 1 AND s.reminder_review_required = 0
    UNION ALL
    SELECT r.ref, r.trigger_ms, r.expires_ms, r.zone, NULL AS snooze_ms, NULL AS outcome, 'daily' AS kind
    FROM daily_check_in_intents r JOIN daily_check_in s ON s.id = 1 AND s.revision = r.revision
    WHERE s.enabled = 1 AND s.review_required = 0
      AND EXISTS(SELECT 1 FROM practice_periods WHERE end_ms IS NULL)
      AND EXISTS(SELECT 1 FROM preferences WHERE id = 1 AND setup_complete = 1)
  )`;
  if (targets === "all")
    return liveAfter === undefined
      ? db.getAllAsync<IntentRow>(select + " ORDER BY trigger_ms, ref")
      : db.getAllAsync<IntentRow>(
          select + " WHERE expires_ms > ? ORDER BY trigger_ms, ref",
          liveAfter,
        );
  const rows: IntentRow[] = [];
  const unique = [...new Set(targets)];
  for (let i = 0; i < unique.length; i += 200) {
    const batch = unique.slice(i, i + 200);
    rows.push(
      ...(await db.getAllAsync<IntentRow>(
        select +
          ` WHERE ref IN (${batch.map(() => "?").join(",")}) ORDER BY trigger_ms, ref`,
        ...batch,
      )),
    );
  }
  return rows;
}

async function planIdsForTargets(
  db: SQLiteDatabase,
  refs: readonly string[],
): Promise<string[]> {
  const plans = new Set<string>();
  const unique = [...new Set(refs)];
  for (let i = 0; i < unique.length; i += 200) {
    const batch = unique.slice(i, i + 200);
    const rows = await db.getAllAsync<{ plan_id: string }>(
      `SELECT DISTINCT plan_id FROM plan_occurrences WHERE id IN (${batch.map(() => "?").join(",")})`,
      ...batch,
    );
    for (const row of rows) plans.add(row.plan_id);
  }
  return [...plans];
}

export async function readReminderPausePolicy(
  db: SQLiteDatabase,
): Promise<(instant: number, scope?: "contact" | "private") => boolean> {
  // Read once per reconciliation, including future pauses and rest dates.
  const pauses = await db.getAllAsync<PauseRow>(
    "SELECT scope, start_ms, end_ms FROM pauses",
  );
  const days = await db.getAllAsync<{ day: string }>(
    "SELECT day FROM day_choices WHERE rest = 1",
  );
  const rest = new Set(days.map((d) => d.day));
  return (instant, scope = "contact") =>
    pauses.some(
      (p) =>
        (p.scope === "full" || scope === "contact") &&
        p.start_ms <= instant &&
        (p.end_ms === null || instant < p.end_ms),
    ) ||
    (scope === "contact" && rest.has(localClock(new Date(instant)).day));
}

export async function isReminderPaused(
  db: SQLiteDatabase,
  instant: number,
  scope: "contact" | "private" = "contact",
): Promise<boolean> {
  return (await readReminderPausePolicy(db))(instant, scope);
}

/** Read on the protected queue, outside a transaction when checking OS access. */
export async function eligiblePlanSnooze(
  db: SQLiteDatabase,
  ref: string,
): Promise<number | null> {
  const row = await db.getFirstAsync<IntentRow>(
    `SELECT r.ref, r.trigger_ms, r.expires_ms, r.zone, r.snooze_ms, o.outcome
     FROM plan_reminder_intents r JOIN plan_occurrences o ON o.id = r.ref
     JOIN plan_versions v ON v.id = o.version_id
     LEFT JOIN plan_occurrence_overrides x ON x.occurrence_id = o.id
     LEFT JOIN plan_reminder_choices c ON c.ref = o.id
     WHERE r.ref = ? AND COALESCE(c.review_required, 0) = 0
       AND (CASE WHEN x.occurrence_id IS NULL THEN v.reminder_review_required ELSE x.reminder_review_required END) = 0
       AND (CASE WHEN x.occurrence_id IS NULL THEN v.reminder_active ELSE x.reminder_active END) = 1`,
    ref,
  );
  const now = Date.now();
  if (
    !row ||
    row.outcome !== null ||
    row.zone !== Intl.DateTimeFormat().resolvedOptions().timeZone
  )
    return null;
  const next = nextPlanSnooze(
    now,
    row.trigger_ms,
    row.snooze_ms,
    row.expires_ms,
  );
  if (next === null) return null;
  const paused = await readReminderPausePolicy(db);
  if (paused(now) || paused(next)) return null;
  const caps = await reminders.capabilities();
  return caps.exactAlarms && caps.notifications === "available" ? next : null;
}

export async function writeReminderIntent(
  db: SQLiteDatabase,
  intent: PlanReminderIntent | null,
  ref: string,
): Promise<void> {
  if (!intent) {
    await db.runAsync("DELETE FROM plan_reminder_intents WHERE ref = ?", ref);
    return;
  }
  const state = await db.getFirstAsync<{
    enabled: number;
    review: number;
    snooze_ms: number | null;
    weekdays: number;
  }>(
    `SELECT CASE WHEN x.occurrence_id IS NULL THEN v.reminder_active ELSE x.reminder_active END AS enabled,
      CASE WHEN COALESCE(c.review_required, 0) = 1 THEN 1
        WHEN x.occurrence_id IS NULL THEN v.reminder_review_required ELSE x.reminder_review_required END AS review,
      c.snooze_ms, CASE WHEN x.occurrence_id IS NULL THEN v.weekdays ELSE x.weekdays END AS weekdays
      FROM plan_occurrences o JOIN plan_versions v ON v.id = o.version_id
      LEFT JOIN plan_occurrence_overrides x ON x.occurrence_id = o.id
      LEFT JOIN plan_reminder_choices c ON c.ref = o.id WHERE o.id = ?`,
    ref,
  );
  if (!state?.enabled || state.review) {
    await db.runAsync("DELETE FROM plan_reminder_intents WHERE ref = ?", ref);
    return;
  }
  const snooze =
    state.snooze_ms !== null &&
    state.snooze_ms > intent.trigger &&
    state.snooze_ms < intent.expires
      ? state.snooze_ms
      : null;
  await db.runAsync(
    `INSERT OR REPLACE INTO plan_reminder_intents (ref, trigger_ms, expires_ms, zone, snooze_ms)
     VALUES (?, ?, ?, ?, ?)`,
    ref,
    intent.trigger,
    intent.expires,
    intent.zone,
    snooze,
  );
  if (!state.weekdays)
    await db.runAsync(
      "INSERT OR REPLACE INTO plan_reminder_choices (ref, snooze_ms, review_required) VALUES (?, ?, 0)",
      ref,
      snooze,
    );
}

/** Called only while holding the protected database queue, outside a transaction. */
async function reconcileInQueue(
  db: SQLiteDatabase,
  targets: "all" | readonly string[],
): Promise<void> {
  const plans =
    targets === "all" ? "all" : await planIdsForTargets(db, targets);
  const now = Date.now();
  const added = [
    ...(await expandPlanReminders(db, now, plans)),
    ...(await expandTransitionReminders(db, now)),
    ...(await expandDailyCheckIn(db, now)),
  ];
  if (targets === "all") {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const stale = await db.getFirstAsync<{ stale: number }>(
      `SELECT 1 AS stale FROM plan_reminder_intents r
       JOIN plan_occurrences o ON o.id = r.ref JOIN plan_versions v ON v.id = o.version_id
       WHERE v.weekdays <> 0 AND COALESCE(r.snooze_ms, r.trigger_ms) > ? AND r.zone <> ?
       UNION ALL
       SELECT 1 AS stale FROM transition_reminder_intents r
       JOIN transition_reminders s ON s.id = r.schedule_id
       WHERE s.enabled = 1 AND r.trigger_ms > ? AND r.zone <> ? LIMIT 1`,
      now,
      zone,
      now,
      zone,
    );
    if (stale) await db.runAsync("DELETE FROM reminder_coverage WHERE id = 1");
    else {
      const through = addPlanDays(
        localClock(new Date(now)).day,
        PLAN_REMINDER_COVERAGE_DAYS - 1,
      );
      await db.runAsync(
        "INSERT OR REPLACE INTO reminder_coverage (id, through_day, zone, prepared_ms) VALUES (1, ?, ?, ?)",
        through,
        zone,
        now,
      );
    }
  }
  const rows = await intents(
    db,
    targets === "all" ? "all" : [...targets, ...added],
    targets === "all" ? now : undefined,
  );
  if (!rows.length) return;
  const caps = await reminders.capabilities();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const paused = await readReminderPausePolicy(db);
  for (const row of rows) {
    results.delete(row.ref);
    // Elapsed requests may already have posted. Never clear or replay them here.
    const trigger = row.snooze_ms ?? row.trigger_ms;
    if (trigger <= Date.now()) continue;
    if (
      row.outcome !== null ||
      row.zone !== zone ||
      row.expires_ms <= row.trigger_ms ||
      !caps.exactAlarms ||
      caps.notifications !== "available" ||
      paused(trigger, row.kind === "plan" ? "contact" : "private")
    ) {
      await reminders.cancel(row.ref);
      continue;
    }
    const result =
      row.kind === "daily"
        ? await reminders.scheduleDaily(row.ref, trigger, row.expires_ms)
        : await reminders.schedule(row.ref, trigger, row.expires_ms, row.kind);
    results.set(row.ref, result);
  }
}

/** Select every pending intent belonging to a series affected by a future edit. */
export async function reminderRefsForPlan(
  db: SQLiteDatabase,
  ref: string,
): Promise<string[]> {
  const rows = await db.getAllAsync<{ ref: string }>(
    `SELECT r.ref FROM plan_reminder_intents r JOIN plan_occurrences o ON o.id = r.ref
     WHERE o.plan_id = (SELECT plan_id FROM plan_occurrences WHERE id = ?)`,
    ref,
  );
  return rows.map((row) => row.ref);
}

/**
 * Invalidate only affected OS jobs before committing. Global pause changes
 * invalidate all jobs. Rebuild committed requests after success or rollback,
 * outside the SQLite transaction. Scheduling failure never reverses a save.
 */
export async function reminderSafeMutation<T>(
  db: SQLiteDatabase,
  operation: () => Promise<T>,
  targets: "all" | readonly string[],
  created?: (result: T) => readonly string[],
): Promise<T> {
  const affected =
    targets === "all" ? [] : (await intents(db, targets)).map((row) => row.ref);
  const any =
    targets === "all"
      ? await db.getFirstAsync<{ found: number }>(
          "SELECT EXISTS(SELECT 1 FROM plan_reminder_intents UNION ALL SELECT 1 FROM transition_reminder_intents UNION ALL SELECT 1 FROM daily_check_in_intents) AS found",
        )
      : null;
  if (affected.length || any?.found) {
    try {
      if (targets === "all") {
        if (!(await reminders.cancelAll()))
          throw new Error("Could not safely update reminders");
      } else {
        for (const ref of affected) {
          if (!(await reminders.cancel(ref)))
            throw new Error("Could not safely update reminders");
        }
      }
    } catch (error) {
      // A partial cancellation must not strand the unchanged committed schedule.
      try {
        await reconcileInQueue(db, targets);
      } catch {
        /* retry on foreground */
      }
      throw error;
    }
  }
  if (targets === "all") results.clear();
  else for (const ref of affected) results.delete(ref);
  let repair: "all" | readonly string[] = targets;
  try {
    const result = await operation();
    if (targets !== "all" && created) repair = [...targets, ...created(result)];
    return result;
  } finally {
    try {
      await reconcileInQueue(db, repair);
    } catch {
      for (const ref of affected) results.delete(ref);
    }
  }
}

/** Re-arm only future, eligible committed requests when the app is active. */
export function reconcileReminders(): Promise<void> {
  return withProtectedDatabase(async (db) => {
    try {
      await reconcileInQueue(db, "all");
    } catch {
      results.clear();
    }
  }).catch(() => {
    // Storage may be unavailable during startup or recovery.
    results.clear();
  });
}

export function readReminderState(ref: string): Promise<DeliveryState> {
  return withProtectedDatabase(async (db) => {
    const row = await db.getFirstAsync<IntentRow>(
      `SELECT r.ref, r.trigger_ms, r.expires_ms, r.zone, r.snooze_ms, o.outcome
       FROM plan_reminder_intents r JOIN plan_occurrences o ON o.id = r.ref
       JOIN plan_versions v ON v.id = o.version_id
       LEFT JOIN plan_occurrence_overrides x ON x.occurrence_id = o.id
       LEFT JOIN plan_reminder_choices c ON c.ref = o.id
       WHERE r.ref = ? AND COALESCE(c.review_required, 0) = 0
         AND (CASE WHEN x.occurrence_id IS NULL THEN v.reminder_review_required ELSE x.reminder_review_required END) = 0
         AND (CASE WHEN x.occurrence_id IS NULL THEN v.reminder_active ELSE x.reminder_active END) = 1`,
      ref,
    );
    if (!row) {
      // An explicitly activated series can begin beyond the prepared window.
      // Its preference remains active even without a materialized alert.
      const occurrence = await db.getFirstAsync<{
        day: string | null;
        time: number | null;
        reminder_minute: number | null;
        reminder_offset_minutes: number | null;
        fixed_ms: number | null;
        weekdays: number;
        enabled: number;
        outcome: string | null;
      }>(
        `SELECT o.due_day AS day, o.due_minute AS time, o.outcome,
         CASE WHEN x.occurrence_id IS NULL THEN v.weekdays ELSE x.weekdays END AS weekdays,
         CASE WHEN COALESCE(c.review_required, 0) = 1 THEN 0
           WHEN x.occurrence_id IS NULL AND v.reminder_review_required = 1 THEN 0
           WHEN x.occurrence_id IS NOT NULL AND x.reminder_review_required = 1 THEN 0
           WHEN x.occurrence_id IS NULL THEN v.reminder_active ELSE x.reminder_active END AS enabled,
         CASE WHEN x.occurrence_id IS NULL THEN v.reminder_minute ELSE x.reminder_minute END AS reminder_minute,
         CASE WHEN x.occurrence_id IS NULL THEN v.reminder_offset_minutes ELSE x.reminder_offset_minutes END AS reminder_offset_minutes,
         CASE WHEN x.occurrence_id IS NULL THEN v.fixed_ms ELSE x.fixed_ms END AS fixed_ms
         FROM plan_occurrences o JOIN plan_versions v ON v.id = o.version_id
         LEFT JOIN plan_occurrence_overrides x ON x.occurrence_id = o.id
         LEFT JOIN plan_reminder_choices c ON c.ref = o.id WHERE o.id = ?`,
        ref,
      );
      if (
        !occurrence?.enabled ||
        !occurrence.weekdays ||
        occurrence.outcome !== null
      )
        return "dormant";
      const intent = occurrenceReminderIntent({
        ref,
        day: occurrence.day,
        time: occurrence.time,
        reminderTime: occurrence.reminder_minute,
        ...(occurrence.reminder_offset_minutes === null
          ? {}
          : {
              reminderOffsetMinutes: occurrence.reminder_offset_minutes,
            }),
        ...(occurrence.fixed_ms === null
          ? {}
          : { fixedInstant: occurrence.fixed_ms }),
      });
      if (!intent) return "needs_attention";
      if (intent.trigger <= Date.now()) return "expired";
      const endDay = addPlanDays(
        localClock(new Date()).day,
        PLAN_REMINDER_COVERAGE_DAYS,
      );
      return intent.trigger >= new Date(endDay + "T00:00:00").getTime()
        ? "outside_horizon"
        : "needs_attention";
    }
    if (row.outcome !== null) return "dormant";
    if ((row.snooze_ms ?? row.trigger_ms) <= Date.now()) return "expired";
    if (row.zone !== Intl.DateTimeFormat().resolvedOptions().timeZone)
      return "zone_changed";
    if (await isReminderPaused(db, row.snooze_ms ?? row.trigger_ms))
      return "paused";
    if (results.get(ref) === "consumed") return "expired";
    return results.get(ref) === "scheduled" ? "scheduled" : "needs_attention";
  });
}

/** Aggregate status for an explicitly saved private transition schedule. */
export function readTransitionReminderState(
  id: string,
): Promise<DeliveryState> {
  return withProtectedDatabase(async (db) => {
    const schedule = await db.getFirstAsync<{
      enabled: number;
      reminder_review_required: number;
    }>(
      "SELECT enabled, reminder_review_required FROM transition_reminders WHERE id = ?",
      id,
    );
    if (!schedule?.enabled || schedule.reminder_review_required)
      return "dormant";
    const now = Date.now();
    const rows = await db.getAllAsync<IntentRow>(
      `SELECT ref, trigger_ms, expires_ms, zone, NULL AS snooze_ms,
       NULL AS outcome, 'transition' AS kind
       FROM transition_reminder_intents WHERE schedule_id = ? AND trigger_ms > ?
       ORDER BY trigger_ms`,
      id,
      now,
    );
    if (!rows.length) return "needs_attention";
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const paused = await readReminderPausePolicy(db);
    const eligible = rows.filter(
      (row) => row.zone === zone && !paused(row.trigger_ms, "private"),
    );
    if (!eligible.length)
      return rows.some((row) => row.zone !== zone) ? "zone_changed" : "paused";
    return eligible.every((row) => results.get(row.ref) === "scheduled")
      ? "scheduled"
      : "needs_attention";
  });
}

/** Last fully expanded local date, independent of OS delivery permission. */
export function readReminderCoverage(): Promise<{ throughDay: string } | null> {
  return withProtectedDatabase(async (db) => {
    const row = await db.getFirstAsync<{ through_day: string; zone: string }>(
      `SELECT c.through_day, c.zone FROM reminder_coverage c WHERE c.id = 1 AND (
        EXISTS (SELECT 1 FROM plan_versions WHERE active = 1 AND reminder_active = 1 AND reminder_review_required = 0 AND weekdays <> 0)
        OR EXISTS (SELECT 1 FROM transition_reminders WHERE enabled = 1 AND reminder_review_required = 0)
      )`,
    );
    return row && row.zone === Intl.DateTimeFormat().resolvedOptions().timeZone
      ? { throughDay: row.through_day }
      : null;
  });
}

/** Aggregate only future prepared daily slots. Never report a delivery as guaranteed. */
export function readDailyCheckInState(): Promise<
  DeliveryState | "no_practices"
> {
  return withProtectedDatabase(async (db) => {
    const schedule = await db.getFirstAsync<DailyCheckInRow>(
      "SELECT * FROM daily_check_in WHERE id = 1",
    );
    if (!schedule?.enabled || schedule.review_required) return "dormant";
    if (!(await hasActivePractices(db))) return "no_practices";
    const rows = await db.getAllAsync<IntentRow>(
      `SELECT ref, trigger_ms, expires_ms, zone, NULL AS snooze_ms, NULL AS outcome, 'daily' AS kind
       FROM daily_check_in_intents WHERE revision = ? AND trigger_ms > ? ORDER BY trigger_ms`,
      schedule.revision,
      Date.now(),
    );
    if (!rows.length) return "needs_attention";
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (rows.some((row) => row.zone !== zone)) return "zone_changed";
    const paused = await readReminderPausePolicy(db);
    const eligible = rows.filter(
      (row) => row.zone === zone && !paused(row.trigger_ms, "private"),
    );
    if (!eligible.length) return "paused";
    // A changed time after today's claim cannot produce a second alert.
    // Native history reports that date as consumed while future dates remain armed.
    const pending = eligible.filter(
      (row) => results.get(row.ref) !== "consumed",
    );
    return pending.length > 0 &&
      pending.every((row) => results.get(row.ref) === "scheduled")
      ? "scheduled"
      : "needs_attention";
  });
}

/** The daily schedule has its own prepared window, including skipped DST dates. */
export function readDailyCheckInCoverage(): Promise<string | null> {
  return withProtectedDatabase(async (db) => {
    const row = await db.getFirstAsync<{
      through_day: string | null;
      coverage_zone: string | null;
    }>(
      "SELECT through_day, coverage_zone FROM daily_check_in WHERE id = 1 AND enabled = 1 AND review_required = 0",
    );
    return row?.coverage_zone ===
      Intl.DateTimeFormat().resolvedOptions().timeZone
      ? row.through_day
      : null;
  });
}
