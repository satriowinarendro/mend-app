import { getPractice, Safety, Practice } from "../practices/catalog";
import {
  DayChoice,
  DayType,
  M1State,
  PauseScope,
  Pause,
} from "../practices/types";

export interface LocalClock {
  day: string;
  minute: number;
  weekday: number;
  zone: string;
  offsetMinutes: number;
}

export function localClock(date: Date): LocalClock {
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    day: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    minute: date.getHours() * 60 + date.getMinutes(),
    weekday: date.getDay(),
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    offsetMinutes: -date.getTimezoneOffset(),
  };
}

export function isCalendarDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + "T00:00:00Z");
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day
  );
}

export function pauseStatus(
  pauses: Partial<Record<PauseScope, Pause>>,
  dayChoice: DayChoice | null,
  now: Date,
): Safety {
  const active = (scope: PauseScope) => {
    const pause = pauses[scope];
    return !!pause && (pause.endsAt === null || now.getTime() < pause.endsAt);
  };
  return {
    contactPaused: active("contact"),
    fullPaused: active("full"),
    rest: dayChoice?.day === localClock(now).day && dayChoice.rest,
  };
}

export function safetyForState(state: M1State, now: Date): Safety {
  const safety = pauseStatus(state.pauses, state.dayChoice, now);
  // A stale snapshot may omit the current day's saved rest choice.
  return state.calendarDay === localClock(now).day
    ? safety
    : { ...safety, rest: true };
}

export function dayTypeFor(now: Date, choice: DayChoice | null): DayType {
  const clock = localClock(now);
  if (choice?.day === clock.day && choice.dayType) return choice.dayType;
  return clock.weekday === 0 || clock.weekday === 6 ? "home" : "office";
}

export type WindowName = "morning" | "lunch" | "afterWork" | "evening";
export interface RoutineWindow {
  name: WindowName;
  start: number;
}

// Illustrative local starts from the design brief. The last start wraps at midnight.
export const DEFAULT_WINDOWS: readonly RoutineWindow[] = [
  { name: "morning", start: 7 * 60 },
  { name: "lunch", start: 12 * 60 + 30 },
  { name: "afterWork", start: 18 * 60 },
  { name: "evening", start: 21 * 60 },
];

// Draft home-day starts. Overrides affect general windows for this date only.
const HOME_WINDOWS: readonly RoutineWindow[] = [
  { name: "morning", start: 8 * 60 },
  { name: "lunch", start: 13 * 60 },
  { name: "afterWork", start: 17 * 60 },
  { name: "evening", start: 21 * 60 },
];

export function windowsForDay(
  now: Date,
  choice: DayChoice | null,
): readonly RoutineWindow[] {
  return dayTypeFor(now, choice) === "home" ? HOME_WINDOWS : DEFAULT_WINDOWS;
}

export function remainingWindows(
  now: Date,
  choice: DayChoice | null,
): RoutineWindow[] {
  return windowsForDay(now, choice).filter(
    (window) => window.start > localClock(now).minute,
  );
}

export function windowAt(
  minute: number,
  windows: readonly RoutineWindow[] = DEFAULT_WINDOWS,
): WindowName | null {
  if (!Number.isInteger(minute) || minute < 0 || minute >= 1440) return null;
  const sorted = [...windows].sort((a, b) => a.start - b.start);
  if (
    !sorted.length ||
    sorted.some(
      (w, i) =>
        !Number.isInteger(w.start) ||
        w.start < 0 ||
        w.start >= 1440 ||
        (i > 0 && sorted[i - 1].start === w.start),
    )
  )
    return null;
  return (
    (sorted.filter((w) => w.start <= minute).at(-1) ?? sorted.at(-1))?.name ??
    null
  );
}

export function todayCue(
  state: M1State,
  now: Date,
): { practice: Practice; text: string } | null {
  const safety = safetyForState(state, now);
  if (safety.contactPaused || safety.fullPaused || safety.rest) return null;
  const practice = getPractice(state.activeIds[0] ?? "");
  if (!practice || practice.checkIn.selection === "manual_only") return null;
  return {
    practice,
    text: state.contexts[practice.id]?.cue || practice.todayReminder,
  };
}
