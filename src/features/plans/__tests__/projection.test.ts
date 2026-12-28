import {
  groupPlanDay,
  projectTodayPlans,
  TODAY_PLAN_LOOKAHEAD_MINUTES,
} from "../projection";
import type { PlanItem } from "../types";

const day = "2026-12-21";
const now = new Date(day + "T12:00:00");

function item(ref: string, overrides: Partial<PlanItem> = {}): PlanItem {
  return {
    ref,
    planId: ref,
    creationOrder: 1,
    sourceDay: day,
    revision: 1,
    title: "Fictional plan",
    day,
    time: 12 * 60,
    weekdays: [],
    promise: false,
    reminderTime: null,
    outcome: null,
    ...overrides,
  };
}

it("D11 / F04 / F07 groups promises first, then creation order, with distinct occurrence identity", () => {
  const a = item("a", { creationOrder: 3 });
  const b = item("b", { creationOrder: 2, promise: true });
  const c = item("c", { creationOrder: 1, promise: true });
  const d = item("d", { planId: "a", creationOrder: 3 });
  const anytime = item("anytime", { time: null });
  const later = item("later", { day: null, time: null });
  const done = item("done", { outcome: "kept" });
  const groups = groupPlanDay([a, b, anytime, later, c, a, done, d]);
  expect(groups.map((g) => g.time)).toEqual([720, null]);
  expect(groups[0].items.map((x) => x.ref)).toEqual(["c", "b", "a", "d"]);
  expect(groups[1].items.map((x) => x.ref)).toEqual(["anytime"]);
  expect([a, b, anytime, later, c, a, done, d].map((x) => x.ref)).toEqual([
    "a",
    "b",
    "anytime",
    "later",
    "c",
    "a",
    "done",
    "d",
  ]);
});

it("F04 / F07 keeps original wall labels and distinguishes fixed instants across zones", () => {
  const early = item("early", {
    time: 720,
    fixedInstant: Date.parse("2026-12-21T12:00:00-05:00"),
    fixedZone: "America/New_York",
  });
  const late = item("late", {
    time: 720,
    fixedInstant: Date.parse("2026-12-21T12:00:00-08:00"),
    fixedZone: "America/Los_Angeles",
  });
  const groups = groupPlanDay([late, early]);
  expect(groups).toHaveLength(2);
  expect(groups.map((g) => [g.day, g.time, g.fixedZone])).toEqual([
    [day, 720, "America/New_York"],
    [day, 720, "America/Los_Angeles"],
  ]);
  // The stored instants are independent of the host time zone.
  expect(groups[0].instant).toBe(early.fixedInstant);
  expect(groups[1].instant).toBe(late.fixedInstant);
  expect(early.day).toBe(day);
  expect(late.time).toBe(720);
});

it("F04 shows due and near groups with a single next timed preview and includes done in the total", () => {
  const at = (ref: string, time: number, extra: Partial<PlanItem> = {}) =>
    item(ref, {
      time,
      fixedInstant: new Date(day + "T00:00:00").getTime() + time * 60_000,
      ...extra,
    });
  const past = at("past", 600);
  const near = at("near", 750);
  const later = at("later", 900);
  const anytime = item("anytime", { time: null });
  const done = at("done", 700, { outcome: "changed" });
  const undated = item("undated", { day: null, time: null });
  const data = {
    items: [later, near, past, anytime, done, past, undated],
    earlierOpen: [],
  };
  const projection = projectTodayPlans(data, day, now);
  expect(projection.hero?.items.map((x) => x.ref)).toEqual(["past"]);
  expect(projection.laterPreview?.items.map((x) => x.ref)).toEqual(["near"]);
  expect(projection.dayTotal).toBe(5);
  expect(past.outcome).toBeNull();
  expect(done.outcome).toBe("changed");
});

it("F04 uses the inclusive provisional lookahead, with Anytime only when no timed action remains", () => {
  const at = (minutes: number) => now.getTime() + minutes * 60_000;
  const near = item("near", {
    time: 780,
    fixedInstant: at(TODAY_PLAN_LOOKAHEAD_MINUTES),
  });
  const far = item("far", {
    time: 781,
    fixedInstant: at(TODAY_PLAN_LOOKAHEAD_MINUTES + 1),
  });
  const anytime = item("anytime", { time: null });
  expect(
    projectTodayPlans({ items: [near], earlierOpen: [] }, day, now).hero?.items,
  ).toEqual([near]);
  const distant = projectTodayPlans(
    { items: [far, anytime], earlierOpen: [] },
    day,
    now,
  );
  expect(distant.hero).toBeNull();
  expect(distant.laterPreview?.items).toEqual([far]);
  const clear = projectTodayPlans(
    { items: [anytime], earlierOpen: [] },
    day,
    now,
  );
  expect(clear.hero?.items).toEqual([anytime]);
  expect(clear.laterPreview).toBeNull();
});

it("D10 / F07 keeps unresolved promises separate across midnight without inferring outcomes", () => {
  const yesterday = "2026-12-20";
  const promise = item("promise", {
    day: yesterday,
    sourceDay: yesterday,
    promise: true,
  });
  const optional = item("optional", { day: yesterday, weekdays: [0] });
  const oneTime = item("one-time", { day: yesterday });
  const missed = item("missed", {
    day: yesterday,
    promise: true,
    outcome: "missed",
  });
  const today = item("today", { promise: true });
  const data = {
    items: [today, promise],
    earlierOpen: [promise, optional, oneTime, missed, promise],
    catchUpPending: true,
  };
  const projection = projectTodayPlans(data, day, now);
  expect(projection.earlierPromises.map((x) => x.ref)).toEqual(["promise"]);
  expect(projection.dayTotal).toBe(1);
  expect(projection.catchUpPending).toBe(true);
  expect(promise.outcome).toBeNull();
  expect(missed.outcome).toBe("missed");
  expect(projectTodayPlans(data, yesterday, now)).toEqual({
    hero: null,
    laterPreview: null,
    earlierPromises: [],
    dayTotal: 0,
    catchUpPending: false,
  });
});

it("F04 does not assign a fabricated instant to a daylight-saving gap", () => {
  const gap = item("gap", { time: 150, timeNeedsReview: true });
  const projection = projectTodayPlans(
    { items: [gap], earlierOpen: [] },
    day,
    now,
  );
  expect(projection.hero).toBeNull();
  expect(projection.laterPreview).toMatchObject({
    instant: null,
    timeNeedsReview: true,
  });
});

it("F04 leads with Anytime when the only timed plan needs time review", () => {
  const gap = item("gap", { time: 150, timeNeedsReview: true });
  const anytime = item("anytime", { time: null });
  const projection = projectTodayPlans(
    { items: [gap, anytime], earlierOpen: [] },
    day,
    now,
  );
  expect(projection.hero?.items).toEqual([anytime]);
  expect(projection.laterPreview).toMatchObject({
    instant: null,
    timeNeedsReview: true,
    items: [gap],
  });
});

it("F04 orders Today by fixed instants while preserving original date membership", () => {
  const early = item("early", {
    time: 900,
    fixedInstant: now.getTime() + 15 * 60_000,
    fixedZone: "America/New_York",
  });
  const late = item("late", {
    time: 600,
    fixedInstant: now.getTime() + 45 * 60_000,
    fixedZone: "America/Los_Angeles",
  });
  const tomorrow = item("tomorrow", {
    day: "2026-12-22",
    time: 0,
    fixedInstant: now.getTime() + 5 * 60_000,
    fixedZone: "Pacific/Kiritimati",
  });
  const projection = projectTodayPlans(
    { items: [late, tomorrow, early], earlierOpen: [] },
    day,
    now,
  );
  expect(projection.hero?.items).toEqual([early]);
  expect(projection.laterPreview?.items).toEqual([late]);
  expect(projection.dayTotal).toBe(2);
  expect(groupPlanDay([early, late]).map((group) => group.time)).toEqual([
    600, 900,
  ]);
});
