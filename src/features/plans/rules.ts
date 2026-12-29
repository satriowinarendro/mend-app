import { isCalendarDay } from "../today/rules";
import { PlanDraft } from "./types";
import { getPractice } from "../practices/catalog";

const DAY_MS = 86_400_000;
export const MAX_REMINDER_OFFSET_MINUTES = 52 * 7 * 24 * 60;

export function isReminderOffset(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= MAX_REMINDER_OFFSET_MINUTES
  );
}

export function requirePlanDay(day: string): string {
  if (
    typeof day !== "string" ||
    !isCalendarDay(day) ||
    day < "1900-01-01" ||
    day > "9998-12-31"
  )
    throw new Error("Invalid plan date");
  return day;
}

// Calendar arithmetic uses UTC dates as labels, avoiding local DST day lengths.
export function addPlanDays(day: string, count: number): string {
  requirePlanDay(day);
  return requirePlanDay(
    new Date(new Date(day + "T12:00:00Z").getTime() + count * DAY_MS)
      .toISOString()
      .slice(0, 10),
  );
}

export function planDayDistance(from: string, to: string): number {
  requirePlanDay(from);
  requirePlanDay(to);
  return Math.round(
    (new Date(to + "T12:00:00Z").getTime() -
      new Date(from + "T12:00:00Z").getTime()) /
      DAY_MS,
  );
}

export function planWeekday(day: string): number {
  return new Date(requirePlanDay(day) + "T12:00:00Z").getUTCDay();
}

// JavaScript selects the earlier offset for a repeated local time.
export function localPlanInstant(day: string, minute: number): number | null {
  requirePlanDay(day);
  const hour = Math.floor(minute / 60);
  const min = minute % 60;
  const date = new Date(
    day +
      "T" +
      String(hour).padStart(2, "0") +
      ":" +
      String(min).padStart(2, "0") +
      ":00",
  );
  if (
    date.getFullYear() !== Number(day.slice(0, 4)) ||
    date.getMonth() + 1 !== Number(day.slice(5, 7)) ||
    date.getDate() !== Number(day.slice(8, 10)) ||
    date.getHours() !== hour ||
    date.getMinutes() !== min
  )
    return null;
  return date.getTime();
}

export function cleanPlanDraft(
  draft: PlanDraft,
  preserveFixedDeadline = false,
  preserveLegacyReminder = false,
  allowHistoricalPractice = false,
): PlanDraft {
  if (
    !draft ||
    typeof draft.title !== "string" ||
    !draft.title.trim() ||
    draft.title.trim().length > 200 ||
    typeof draft.promise !== "boolean" ||
    (draft.practiceId != null &&
      (typeof draft.practiceId !== "string" ||
        !draft.practiceId.length ||
        draft.practiceId.length > 200 ||
        (!allowHistoricalPractice && !getPractice(draft.practiceId)))) ||
    !Array.isArray(draft.weekdays) ||
    draft.weekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6) ||
    new Set(draft.weekdays).size !== draft.weekdays.length
  )
    throw new Error("Invalid plan");
  if (draft.day !== null) requirePlanDay(draft.day);
  const validMinute = (value: number | null) =>
    value === null || (Number.isInteger(value) && value >= 0 && value < 1440);
  if (
    !validMinute(draft.time) ||
    !validMinute(draft.reminderTime) ||
    (draft.reminderOffsetMinutes !== undefined &&
      (!isReminderOffset(draft.reminderOffsetMinutes) ||
        !draft.day ||
        draft.time === null ||
        draft.reminderTime !== null)) ||
    (draft.day === null &&
      (draft.time !== null ||
        draft.reminderTime !== null ||
        draft.weekdays.length))
  )
    throw new Error("Invalid plan schedule");
  if (
    draft.day &&
    draft.time !== null &&
    !preserveFixedDeadline &&
    localPlanInstant(draft.day, draft.time) === null
  )
    throw new Error("Choose a valid local time");
  if (
    draft.day &&
    draft.reminderTime !== null &&
    !preserveLegacyReminder &&
    localPlanInstant(draft.day, draft.reminderTime) === null
  )
    throw new Error("Choose a valid reminder time");
  return {
    title: draft.title.trim(),
    day: draft.day,
    time: draft.time,
    weekdays: [...draft.weekdays].sort((a, b) => a - b),
    promise: draft.promise,
    reminderTime: draft.reminderTime,
    ...(draft.practiceId == null ? {} : { practiceId: draft.practiceId }),
    ...(draft.reminderOffsetMinutes === undefined
      ? {}
      : { reminderOffsetMinutes: draft.reminderOffsetMinutes }),
  };
}

export function weekdayMask(days: number[]): number {
  return days.reduce((mask, day) => mask | (1 << day), 0);
}

export function weekdaysFromMask(mask: number): number[] {
  return Array.from({ length: 7 }, (_, day) => day).filter(
    (day) => (mask & (1 << day)) !== 0,
  );
}
