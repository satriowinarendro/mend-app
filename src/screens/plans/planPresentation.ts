import { isCalendarDay } from "../../features/today/rules";
import type { PlanGroup } from "../../features/plans/projection";
import { addPlanDays } from "../../features/plans/rules";

export const weekdays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export function shiftDay(day: string, amount: number): string {
  try {
    return addPlanDays(day, amount);
  } catch {
    return day;
  }
}

const dayFormat = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
});

export function formatDay(day: string): string {
  return isCalendarDay(day)
    ? dayFormat.format(new Date(day + "T12:00:00Z"))
    : day;
}

export function formatTime(minutes: number): string {
  return timeFormat.format(new Date(Date.UTC(2000, 0, 1, 0, minutes)));
}

export function inputTime(minutes: number | null): string {
  if (minutes === null) return "";
  return (
    String(Math.floor(minutes / 60)).padStart(2, "0") +
    ":" +
    String(minutes % 60).padStart(2, "0")
  );
}

export function parseTime(value: string): number | null | undefined {
  if (!value.trim()) return null;
  const match = /^(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return undefined;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : undefined;
}

export function repeatLabel(days: number[]): string {
  if (!days.length) return "One time";
  if (days.length === 7) return "Every day";
  if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))) {
    return "Weekdays";
  }
  return [...days]
    .sort((a, b) => a - b)
    .map((d) => weekdays[d].slice(0, 3))
    .join(", ");
}

export function groupTimeLabel(group: PlanGroup): string {
  if (group.timeNeedsReview && group.time !== null)
    return formatTime(group.time) + " · Time needs review";
  if (group.time === null) return "Anytime";
  const zone = group.fixedZone;
  return (
    formatTime(group.time) +
    (zone && zone !== Intl.DateTimeFormat().resolvedOptions().timeZone
      ? " · " + zone
      : "")
  );
}
