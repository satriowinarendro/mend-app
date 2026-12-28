import type { SQLiteDatabase } from "expo-sqlite";
import type { PlanReminderIntent } from "../../features/reminders/planReminder";
import { localClock } from "../../features/today/rules";
import { withProtectedDatabase } from "../../storage/database";
import { reminders, type ScheduleResult } from "./nativeReminders";

interface IntentRow {
  ref: string;
  trigger_ms: number;
  expires_ms: number;
  zone: string;
  outcome: string | null;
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
  | "needs_attention"
  | "scheduled";

const results = new Map<string, ScheduleResult>();

async function intents(
  db: SQLiteDatabase,
  targets: "all" | readonly string[] = "all",
): Promise<IntentRow[]> {
  if (targets !== "all" && !targets.length) return [];
  const single = targets !== "all" && targets.length === 1 ? targets[0] : null;
  return db
    .getAllAsync<IntentRow>(
      `SELECT r.ref, r.trigger_ms, r.expires_ms, r.zone, o.outcome
     FROM plan_reminder_intents r JOIN plan_occurrences o ON o.id = r.ref
     ${single === null ? "" : "WHERE r.ref = ?"}
     ORDER BY r.trigger_ms, r.ref`,
      ...(single === null ? [] : [single]),
    )
    .then((rows) =>
      targets === "all"
        ? rows
        : rows.filter((row) => targets.includes(row.ref)),
    );
}

async function isPaused(db: SQLiteDatabase, instant: number): Promise<boolean> {
  // Personal plans have no explicit scope. Apply contact protection.
  const pauses = await db.getAllAsync<PauseRow>(
    "SELECT scope, start_ms, end_ms FROM pauses",
  );
  if (
    pauses.some(
      (p) => p.start_ms <= instant && (p.end_ms === null || instant < p.end_ms),
    )
  )
    return true;
  const day = localClock(new Date(instant)).day;
  const choice = await db.getFirstAsync<{ rest: number }>(
    "SELECT rest FROM day_choices WHERE day = ?",
    day,
  );
  return choice?.rest === 1;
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
  await db.runAsync(
    `INSERT OR REPLACE INTO plan_reminder_intents (ref, trigger_ms, expires_ms, zone)
     VALUES (?, ?, ?, ?)`,
    ref,
    intent.trigger,
    intent.expires,
    intent.zone,
  );
}

/** Called only while holding the protected database queue, outside a transaction. */
async function reconcileInQueue(
  db: SQLiteDatabase,
  targets: "all" | readonly string[],
): Promise<void> {
  const rows = await intents(db, targets);
  if (!rows.length) return;
  const caps = await reminders.capabilities();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  for (const row of rows) {
    results.delete(row.ref);
    // Elapsed requests may already have posted. Never clear or replay them here.
    if (row.trigger_ms <= Date.now()) continue;
    if (
      row.outcome !== null ||
      row.zone !== zone ||
      row.expires_ms <= row.trigger_ms ||
      !caps.exactAlarms ||
      caps.notifications !== "available" ||
      (await isPaused(db, row.trigger_ms))
    ) {
      await reminders.cancel(row.ref);
      continue;
    }
    const result = await reminders.schedule(
      row.ref,
      row.trigger_ms,
      row.expires_ms,
    );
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
  const affected = (await intents(db, targets)).map((row) => row.ref);
  if (affected.length) {
    if (targets === "all") {
      if (!(await reminders.cancelAll()))
        throw new Error("Could not safely update reminders");
    } else {
      for (const ref of affected) {
        if (!(await reminders.cancel(ref)))
          throw new Error("Could not safely update reminders");
      }
    }
  }
  for (const ref of affected) results.delete(ref);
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
      `SELECT r.ref, r.trigger_ms, r.expires_ms, r.zone, o.outcome
       FROM plan_reminder_intents r JOIN plan_occurrences o ON o.id = r.ref
       WHERE r.ref = ?`,
      ref,
    );
    if (!row || row.outcome !== null) return "dormant";
    if (row.trigger_ms <= Date.now()) return "expired";
    if (row.zone !== Intl.DateTimeFormat().resolvedOptions().timeZone)
      return "zone_changed";
    if (await isPaused(db, row.trigger_ms)) return "paused";
    if (results.get(ref) === "consumed") return "expired";
    return results.get(ref) === "scheduled" ? "scheduled" : "needs_attention";
  });
}
