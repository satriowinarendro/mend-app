import { localClock } from "../today/rules";
import { localPlanInstant } from "./rules";
import type { PlanItem, TodayPlans } from "./types";

/** A reversible design assumption pending prototype validation. */
export const TODAY_PLAN_LOOKAHEAD_MINUTES = 60;

export interface PlanGroup {
  key: string;
  day: string;
  time: number | null;
  /** Null for Anytime or a local time that needs review. */
  instant: number | null;
  timeNeedsReview: boolean;
  /** Present when every item in the group shares an original zone. */
  fixedZone?: string;
  items: PlanItem[];
}

export interface TodayPlanProjection {
  hero: PlanGroup | null;
  laterPreview: PlanGroup | null;
  earlierPromises: PlanItem[];
  dayTotal: number;
  catchUpPending: boolean;
}

function uniqueItems(items: readonly PlanItem[]): PlanItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.ref)) return false;
    seen.add(item.ref);
    return true;
  });
}

function compareItems(a: PlanItem, b: PlanItem): number {
  return (
    Number(b.promise) - Number(a.promise) ||
    a.creationOrder - b.creationOrder ||
    a.ref.localeCompare(b.ref)
  );
}

/** Group open dated occurrences without changing their stored day or wall time. */
export function groupPlanDay(items: readonly PlanItem[]): PlanGroup[] {
  const groups = new Map<string, PlanGroup>();
  for (const item of uniqueItems(items)) {
    if (!item.day || item.outcome !== null) continue;
    const instant =
      item.time === null || item.timeNeedsReview
        ? null
        : (item.fixedInstant ?? localPlanInstant(item.day, item.time));
    const key = JSON.stringify([item.day, item.time, instant]);
    const group = groups.get(key);
    if (group) {
      group.items.push(item);
      if (group.fixedZone !== item.fixedZone) delete group.fixedZone;
    } else {
      groups.set(key, {
        key,
        day: item.day,
        time: item.time,
        instant,
        timeNeedsReview: item.time !== null && instant === null,
        ...(item.fixedZone ? { fixedZone: item.fixedZone } : {}),
        items: [item],
      });
    }
  }
  const result = [...groups.values()];
  for (const group of result) group.items.sort(compareItems);
  return result.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      (a.time ?? 1440) - (b.time ?? 1440) ||
      (a.instant ?? Number.POSITIVE_INFINITY) -
        (b.instant ?? Number.POSITIVE_INFINITY) ||
      a.key.localeCompare(b.key),
  );
}

/** Today uses actual deadlines for proximity while keeping original day labels. */
export function projectTodayPlans(
  data: TodayPlans,
  day: string,
  now: Date,
): TodayPlanProjection {
  // A stale read can arrive after midnight or a time-zone change.
  if (localClock(now).day !== day) {
    return {
      hero: null,
      laterPreview: null,
      earlierPromises: [],
      dayTotal: 0,
      catchUpPending: false,
    };
  }
  const dated = uniqueItems(data.items).filter((item) => item.day === day);
  const groups = groupPlanDay(dated);
  const timed = groups
    .filter((group) => group.time !== null)
    .sort(
      (a, b) =>
        (a.instant ?? Number.POSITIVE_INFINITY) -
          (b.instant ?? Number.POSITIVE_INFINITY) ||
        (a.time ?? 1440) - (b.time ?? 1440) ||
        a.key.localeCompare(b.key),
    );
  const first = timed.find((group) => group.instant !== null);
  const cutoff = now.getTime() + TODAY_PLAN_LOOKAHEAD_MINUTES * 60_000;
  const hero = first
    ? first.instant !== null && first.instant <= cutoff
      ? first
      : null
    : (groups.find((group) => group.time === null) ?? null);
  const laterPreview = timed.find((group) => group.key !== hero?.key) ?? null;
  const earlier = uniqueItems(data.earlierOpen).filter(
    (item) =>
      item.day !== null &&
      item.day < day &&
      item.promise &&
      item.outcome === null,
  );
  return {
    hero,
    laterPreview,
    earlierPromises: groupPlanDay(earlier).flatMap((group) => group.items),
    dayTotal: dated.length,
    catchUpPending: data.catchUpPending === true,
  };
}
