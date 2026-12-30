import type { SQLiteDatabase } from "expo-sqlite";
import { addPlanDays, localPlanInstant } from "../features/plans/rules";
import { REMINDER_MAX_LATENESS_MS } from "../features/reminders/planReminder";
import { localClock } from "../features/today/rules";
import { reminders } from "../runtime/reminders/nativeReminders";
import { PLAN_REMINDER_COVERAGE_DAYS } from "./planReminderExpansion";

export interface DailyCheckInRow {
  id: number;
  slot_id: string;
  minute: number;
  enabled: number;
  review_required: number;
  revision: number;
}

export async function hasActivePractices(db: SQLiteDatabase): Promise<boolean> {
  const row = await db.getFirstAsync<{ active: number }>(
    `SELECT EXISTS(SELECT 1 FROM practice_periods WHERE end_ms IS NULL)
       AND EXISTS(SELECT 1 FROM preferences WHERE id = 1 AND setup_complete = 1) AS active`,
  );
  return row?.active === 1;
}

export function dailyCheckInRef(slotId: string, day: string): string {
  return slotId + "~" + day;
}

/** Materialize only future local dates. A missing DST wall time is skipped. */
export async function expandDailyCheckIn(
  db: SQLiteDatabase,
  now: number,
): Promise<string[]> {
  const schedule = await db.getFirstAsync<DailyCheckInRow>(
    "SELECT * FROM daily_check_in WHERE id = 1",
  );
  if (
    !schedule?.enabled ||
    schedule.review_required ||
    !(await hasActivePractices(db))
  )
    return [];

  const today = localClock(new Date(now)).day;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // A zone change invalidates wall-time alarms before replacing their intents.
  const stale = await db.getAllAsync<{ ref: string }>(
    "SELECT ref FROM daily_check_in_intents WHERE zone <> ?",
    zone,
  );
  for (const row of stale) {
    if (!(await reminders.cancel(row.ref)))
      throw new Error("Could not safely update daily check-in");
    await db.runAsync(
      "DELETE FROM daily_check_in_intents WHERE ref = ?",
      row.ref,
    );
  }
  // Expired rows cannot be opened. The native claim history remains authoritative.
  await db.runAsync(
    "DELETE FROM daily_check_in_intents WHERE expires_ms <= ?",
    now,
  );

  const added: string[] = [];
  for (let offset = 0; offset < PLAN_REMINDER_COVERAGE_DAYS; offset++) {
    const day = addPlanDays(today, offset);
    const trigger = localPlanInstant(day, schedule.minute);
    if (trigger === null || trigger <= now) continue;
    const end = new Date(trigger);
    end.setHours(24, 0, 0, 0);
    const expires = Math.min(trigger + REMINDER_MAX_LATENESS_MS, end.getTime());
    if (expires <= trigger) continue;
    const ref = dailyCheckInRef(schedule.slot_id, day);
    const result = await db.runAsync(
      `INSERT OR IGNORE INTO daily_check_in_intents
         (ref, day, trigger_ms, expires_ms, zone, revision) VALUES (?, ?, ?, ?, ?, ?)`,
      ref,
      day,
      trigger,
      expires,
      zone,
      schedule.revision,
    );
    if (result.changes) added.push(ref);
  }
  await db.runAsync(
    "UPDATE daily_check_in SET through_day = ?, coverage_zone = ? WHERE id = 1",
    addPlanDays(today, PLAN_REMINDER_COVERAGE_DAYS - 1),
    zone,
  );
  return added;
}
