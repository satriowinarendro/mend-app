import { localPlanInstant } from "../plans/rules";
import type { PlanItem } from "../plans/types";

export interface PlanReminderIntent {
  ref: string;
  trigger: number;
  expires: number;
  zone: string;
}

export const REMINDER_MAX_LATENESS_MS = 60 * 60 * 1000;

/** Resolve the explicitly chosen local date and time once, including DST. */
export function planReminderIntent(
  item: Pick<PlanItem, "ref" | "day" | "weekdays" | "reminderTime">,
): PlanReminderIntent | null {
  if (!item.day || item.weekdays.length || item.reminderTime === null)
    return null;
  const trigger = localPlanInstant(item.day, item.reminderTime);
  if (trigger === null) return null;
  const tomorrow = new Date(item.day + "T00:00:00");
  tomorrow.setDate(tomorrow.getDate() + 1);
  const expires = Math.min(
    trigger + REMINDER_MAX_LATENESS_MS,
    tomorrow.getTime(),
  );
  if (!Number.isSafeInteger(expires) || expires <= trigger) return null;
  return {
    ref: item.ref,
    trigger,
    expires,
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}
