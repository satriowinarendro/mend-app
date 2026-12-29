import type { SQLiteDatabase } from "expo-sqlite";
import {
  addPlanDays,
  planDayDistance,
  planWeekday,
} from "../features/plans/rules";

export interface VersionRow {
  id: string;
  plan_id: string;
  source_start: string | null;
  source_end: string | null;
  active: number;
  skip_first: number;
  include_start: number;
  anchor_day: string | null;
  title: string;
  due_minute: number | null;
  weekdays: number;
  promise: number;
  reminder_minute: number | null;
  reminder_offset_minutes: number | null;
  reminder_active: number;
  fixed_ms: number | null;
  zone: string | null;
  next_source_day: string | null;
}

export function effectiveDay(version: VersionRow, source: string): string {
  if (!version.source_start || !version.anchor_day)
    throw new Error("Invalid plan version");
  return addPlanDays(
    version.anchor_day,
    planDayDistance(version.source_start, source),
  );
}

export function sourceForDay(version: VersionRow, day: string): string | null {
  if (!version.source_start || !version.anchor_day) return null;
  if (day < version.anchor_day) return null;
  const distance = planDayDistance(version.anchor_day, day);
  if (distance > planDayDistance(version.source_start, "9998-12-31"))
    return null;
  const source = addPlanDays(version.source_start, distance);
  if (
    source < version.source_start ||
    (version.source_end && source >= version.source_end)
  )
    return null;
  if (source === version.source_start) {
    if (version.skip_first) return null;
    if (!version.weekdays || version.include_start) return source;
  } else if (!version.weekdays) return null;
  if (!(version.weekdays & (1 << planWeekday(day)))) return null;
  return source;
}

export function occurrenceRef(planId: string, source: string | null): string {
  return planId + "~" + (source ?? "later");
}

export async function materialize(
  db: SQLiteDatabase,
  version: VersionRow,
  source: string,
): Promise<void> {
  const day = effectiveDay(version, source);
  await db.runAsync(
    `INSERT OR IGNORE INTO plan_occurrences
     (id, plan_id, version_id, source_day, source_key, due_day, due_minute)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    occurrenceRef(version.plan_id, source),
    version.plan_id,
    version.id,
    source,
    source,
    day,
    version.due_minute,
  );
}
