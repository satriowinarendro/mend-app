import type { SQLiteDatabase } from "expo-sqlite";
import {
  addPlanDays,
  localPlanInstant,
  planWeekday,
} from "../features/plans/rules";
import { localClock } from "../features/today/rules";
import { REMINDER_MAX_LATENESS_MS } from "../features/reminders/planReminder";
import { PLAN_REMINDER_COVERAGE_DAYS } from "./planReminderExpansion";

interface TransitionSchedule {
  id: string;
  minute: number;
  weekdays: number;
}

/** Create only future, explicitly enabled private transition slots. */
export async function expandTransitionReminders(
  db: SQLiteDatabase,
  now: number,
): Promise<string[]> {
  const schedules = await db.getAllAsync<TransitionSchedule>(
    "SELECT id, minute, weekdays FROM transition_reminders WHERE enabled = 1 AND reminder_review_required = 0",
  );
  const today = localClock(new Date(now)).day;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const added: string[] = [];
  for (const schedule of schedules) {
    for (let offset = 0; offset < PLAN_REMINDER_COVERAGE_DAYS; offset++) {
      const day = addPlanDays(today, offset);
      if (!(schedule.weekdays & (1 << planWeekday(day)))) continue;
      // A nonexistent wall time is skipped. Repeated times resolve to the earlier offset.
      const trigger = localPlanInstant(day, schedule.minute);
      if (trigger === null || trigger <= now) continue;
      const end = new Date(trigger);
      end.setHours(24, 0, 0, 0);
      const expires = Math.min(
        trigger + REMINDER_MAX_LATENESS_MS,
        end.getTime(),
      );
      if (expires <= trigger) continue;
      const ref = schedule.id + "~" + day;
      const result = await db.runAsync(
        `INSERT OR IGNORE INTO transition_reminder_intents
         (ref, schedule_id, source_day, trigger_ms, expires_ms, zone)
         VALUES (?, ?, ?, ?, ?, ?)`,
        ref,
        schedule.id,
        day,
        trigger,
        expires,
        zone,
      );
      if (result.changes) added.push(ref);
    }
  }
  return added;
}
