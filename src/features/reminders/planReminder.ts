import {
  isReminderOffset,
  localPlanInstant,
  requirePlanDay,
} from "../plans/rules";
import type { PlanItem } from "../plans/types";
export { isReminderOffset, MAX_REMINDER_OFFSET_MINUTES } from "../plans/rules";

export interface PlanReminderIntent {
  ref: string;
  trigger: number;
  expires: number;
  zone: string;
}

export const REMINDER_MAX_LATENESS_MS = 60 * 60 * 1000;
export const PLAN_SNOOZE_MS = 10 * 60 * 1000;

/** Snooze only within the original alert's validity interval. */
export function nextPlanSnooze(
  now: number,
  trigger: number,
  snooze: number | null,
  expires: number,
): number | null {
  const effective = snooze ?? trigger;
  const next = Math.max(now, effective) + PLAN_SNOOZE_MS;
  return Number.isSafeInteger(next) && now < expires && next < expires
    ? next
    : null;
}
/** Resolve the due instant first, then subtract elapsed time across DST. */
export function relativeReminderInstant(
  day: string | null,
  time: number | null,
  offsetMinutes: number,
  fixedInstant?: number,
): number | null {
  if (
    !day ||
    time === null ||
    !Number.isInteger(time) ||
    time < 0 ||
    time >= 1440 ||
    !isReminderOffset(offsetMinutes)
  )
    return null;
  let due: number | null;
  try {
    requirePlanDay(day);
    due = fixedInstant ?? localPlanInstant(day, time);
  } catch {
    return null;
  }
  if (due === null || !Number.isSafeInteger(due)) return null;
  const trigger = due - offsetMinutes * 60_000;
  return Number.isSafeInteger(trigger) ? trigger : null;
}

/** Resolve the explicitly chosen local date and time once, including DST. */
export function planReminderIntent(
  item: Pick<
    PlanItem,
    | "ref"
    | "day"
    | "time"
    | "weekdays"
    | "reminderTime"
    | "reminderOffsetMinutes"
    | "fixedInstant"
  >,
): PlanReminderIntent | null {
  if (item.weekdays.length) return null;
  return occurrenceReminderIntent(item);
}

/** Resolve a single immutable occurrence, including an instance of a series. */
export function occurrenceReminderIntent(
  item: Pick<
    PlanItem,
    | "ref"
    | "day"
    | "time"
    | "reminderTime"
    | "reminderOffsetMinutes"
    | "fixedInstant"
  >,
): PlanReminderIntent | null {
  if (!item.day) return null;
  const relative = item.reminderOffsetMinutes !== undefined;
  const trigger = relative
    ? relativeReminderInstant(
        item.day,
        item.time,
        item.reminderOffsetMinutes!,
        item.fixedInstant,
      )
    : item.reminderTime === null
      ? null
      : localPlanInstant(item.day, item.reminderTime);
  if (trigger === null) return null;
  // Delivery can cross the plan's date. Limit lateness at the end of the
  // trigger's local day, just as for legacy same-day reminders.
  const tomorrow = new Date(trigger);
  tomorrow.setHours(24, 0, 0, 0);
  const expires = Math.min(
    trigger + REMINDER_MAX_LATENESS_MS,
    tomorrow.getTime(),
  );
  // The native intent store only accepts nonnegative epoch timestamps.
  if (trigger < 0) return null;
  if (!Number.isSafeInteger(expires) || expires <= trigger) return null;
  return {
    ref: item.ref,
    trigger,
    expires,
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}
