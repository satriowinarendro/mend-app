import {
  dayTypeFor,
  isCalendarDay,
  localClock,
  pauseStatus,
  remainingWindows,
  todayCue,
  windowAt,
} from "../rules";
import { M1State } from "../../practices/types";

const initial: M1State = {
  calendarDay: "2026-12-23",
  setupComplete: true,
  discovery: [],
  activeIds: ["space.03"],
  savedIds: [],
  contexts: {},
  pauses: {},
  dayChoice: null,
};

it("suppresses cues when the snapshot belongs to a different local day", () => {
  const now = new Date(2026, 11, 22, 12);
  const state = { ...initial, activeIds: ["decisions.01"] };
  expect(todayCue(state, now)).toBeNull();
  expect(todayCue(state, new Date(2026, 11, 23, 12))?.practice.id).toBe(
    "decisions.01",
  );
});

it("suppresses manual-only and paused Today cues", () => {
  const now = new Date(2026, 11, 23, 12);
  expect(todayCue(initial, now)).toBeNull();
  expect(
    todayCue(
      {
        ...initial,
        activeIds: ["decisions.01"],
        pauses: {
          contact: { scope: "contact", startedAt: now.getTime(), endsAt: null },
        },
      },
      now,
    ),
  ).toBeNull();
});

it("F04 changes only today's general windows and wraps at midnight", () => {
  const now = new Date(2026, 11, 23, 14);
  const day = localClock(now).day;
  const choice = { day, dayType: "home" as const, rest: false };
  expect(dayTypeFor(now, null)).toBe("office");
  expect(dayTypeFor(now, choice)).toBe("home");
  expect(remainingWindows(now, choice)[0].start).toBe(17 * 60);
  expect(remainingWindows(now, null)[0].start).toBe(18 * 60);
  expect(dayTypeFor(new Date(2026, 11, 24, 14), choice)).toBe("office");
  expect(windowAt(0)).toBe("evening");
  expect(windowAt(7 * 60)).toBe("morning");
  expect(windowAt(1440)).toBeNull();
  expect(isCalendarDay("2026-02-30")).toBe(false);
});

it("F05b keeps rest and independent pauses distinct", () => {
  const now = new Date(2026, 11, 23, 14);
  const day = localClock(now).day;
  const pauses = {
    full: {
      scope: "full" as const,
      startedAt: now.getTime() - 10,
      endsAt: null,
    },
    contact: {
      scope: "contact" as const,
      startedAt: now.getTime() - 20,
      endsAt: now.getTime(),
    },
  };
  expect(pauseStatus(pauses, { day, dayType: null, rest: true }, now)).toEqual({
    fullPaused: true,
    contactPaused: false,
    rest: true,
  });
  expect(
    pauseStatus(
      pauses,
      { day, dayType: null, rest: true },
      new Date(2026, 11, 24),
    ),
  ).toEqual({ fullPaused: true, contactPaused: false, rest: false });
});

it("F05b keeps an indefinite pause when the wall clock moves backwards", () => {
  const now = new Date(2026, 11, 23, 12);
  const pauses = {
    contact: {
      scope: "contact" as const,
      startedAt: now.getTime() + 60_000,
      endsAt: null,
    },
  };
  expect(pauseStatus(pauses, null, now).contactPaused).toBe(true);
});
