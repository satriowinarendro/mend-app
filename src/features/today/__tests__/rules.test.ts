import {
  isCalendarDay,
  localClock,
  pauseStatus,
  todayCue,
  windowAt,
  DEFAULT_WINDOWS,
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

it("F04 uses one automatic local schedule and wraps at midnight", () => {
  expect(DEFAULT_WINDOWS.map((window) => window.start)).toEqual([
    7 * 60,
    12 * 60 + 30,
    18 * 60,
    21 * 60,
  ]);
  expect(windowAt(0)).toBe("evening");
  expect(windowAt(7 * 60 - 1)).toBe("evening");
  expect(windowAt(7 * 60)).toBe("morning");
  expect(windowAt(12 * 60 + 30)).toBe("lunch");
  expect(windowAt(18 * 60)).toBe("afterWork");
  expect(windowAt(21 * 60)).toBe("evening");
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
