import * as Crypto from "expo-crypto";
import type { SQLiteDatabase } from "expo-sqlite";
import {
  addPlanDays,
  localPlanInstant,
  planWeekday,
} from "../../features/plans/rules";
import { occurrenceReminderIntent } from "../../features/reminders/planReminder";
import { localClock } from "../../features/today/rules";
import {
  dailyCheckInRef,
  hasActivePractices,
} from "../../storage/dailyCheckInExpansion";
import { withProtectedDatabase } from "../../storage/database";
import { reminders } from "./nativeReminders";
import { readReminderPausePolicy } from "./reminderCoordinator";

/** Opaque values obtained from the native bridge after the access gate opens. */
export interface OpenReminderMember {
  slot: string;
  trigger: number;
}

export type ReminderGroupTarget =
  | {
      kind: "plan";
      ref: string;
      title: string;
      promise: boolean;
      revision: number;
      trigger: number;
    }
  | {
      kind: "transition";
      id: string;
      label: string;
      revision: number;
      trigger: number;
    }
  | {
      kind: "daily_check_in";
      id: "daily-check-in";
      day: string;
      revision: number;
      trigger: number;
    };

interface PlanRow {
  ref: string;
  title: string;
  promise: number;
  revision: number;
  creation_order: number;
  day: string | null;
  time: number | null;
  reminder_minute: number | null;
  reminder_offset_minutes: number | null;
  fixed_ms: number | null;
  trigger_ms: number;
  snooze_ms: number | null;
  expires_ms: number;
  zone: string;
  authorized: number;
}
interface TransitionRow {
  ref: string;
  id: string;
  label: string;
  revision: number;
  minute: number;
  weekdays: number;
  source_day: string;
  trigger_ms: number;
  expires_ms: number;
  zone: string;
}

async function slotFor(ref: string): Promise<string> {
  // Matches ReminderSlot.fromReference, which hashes the UTF-8 occurrence ref.
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, ref);
}

function readSlots(
  members: readonly OpenReminderMember[],
  now: number,
): Map<string, number> | null {
  if (!Array.isArray(members) || !members.length || members.length > 2000)
    return null;
  const slots = new Map<string, number>();
  for (const member of members) {
    if (
      !member ||
      typeof member.slot !== "string" ||
      !/^[0-9a-f]{64}$/.test(member.slot) ||
      !Number.isSafeInteger(member.trigger) ||
      member.trigger < 0 ||
      member.trigger > now
    )
      return null;
    const prior = slots.get(member.slot);
    if (prior !== undefined && prior !== member.trigger) return null;
    slots.set(member.slot, member.trigger);
  }
  return slots;
}

/**
 * Resolve an open and identify an otherwise stale daily reminder when its
 * opaque slot still matches the protected schedule. Unknown slots stay unknown.
 */
export function resolveReminderOpen(
  resolveNativeMembers: () => Promise<readonly OpenReminderMember[] | null>,
): Promise<{ targets: ReminderGroupTarget[]; staleDaily: boolean }> {
  return withProtectedDatabase(async (db) => {
    const members = await resolveNativeMembers();
    if (!members) return { targets: [], staleDaily: false };
    const targets = await resolveReminderGroupInQueue(db, members);
    if (targets.length) return { targets, staleDaily: false };

    const slots = readSlots(members, Date.now());
    if (!slots) return { targets, staleDaily: false };
    const schedule = await db.getFirstAsync<{ slot_id: string }>(
      "SELECT slot_id FROM daily_check_in WHERE id = 1",
    );
    if (!schedule) return { targets, staleDaily: false };

    // The original local date is within one day of the trigger's UTC date,
    // even if the device has since changed time zones. Check the hash only.
    const candidates = new Map<string, Set<number>>();
    for (const trigger of new Set(slots.values())) {
      const day = new Date(trigger).toISOString().slice(0, 10);
      for (const offset of [-1, 0, 1]) {
        const candidate = addPlanDays(day, offset);
        const triggers = candidates.get(candidate) ?? new Set<number>();
        triggers.add(trigger);
        candidates.set(candidate, triggers);
      }
    }
    for (const [day, triggers] of candidates) {
      const trigger = slots.get(
        await slotFor(dailyCheckInRef(schedule.slot_id, day)),
      );
      if (trigger !== undefined && triggers.has(trigger))
        return { targets, staleDaily: true };
    }
    return { targets, staleDaily: false };
  });
}

/**
 * Resolve only after setup and the protected access gate have succeeded.
 * This function is read-only. A stale or unavailable member is discarded.
 * Re-run it before navigating from a displayed group and compare revisions.
 */
export function resolveReminderGroup(
  resolveNativeMembers: () => Promise<readonly OpenReminderMember[] | null>,
): Promise<ReminderGroupTarget[]> {
  // All reminder edits cancel their native slots on this same queue. Resolve
  // the native token while holding the queue so an edit cannot intervene.
  return withProtectedDatabase(async (db) => {
    const members = await resolveNativeMembers();
    return members ? resolveReminderGroupInQueue(db, members) : [];
  });
}

/** Resolve while the caller holds the protected database queue. */
export async function resolveReminderGroupInQueue(
  db: SQLiteDatabase,
  members: readonly OpenReminderMember[],
): Promise<ReminderGroupTarget[]> {
  const now = Date.now();
  const slots = readSlots(members, now);
  if (!slots) return [];
  const caps = await reminders.capabilities();
  if (!caps.exactAlarms || caps.notifications !== "available") return [];
  const triggers = [...new Set(slots.values())];
  const paused = await readReminderPausePolicy(db);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const plans = new Map<string, PlanRow>();
  const transitions = new Map<string, TransitionRow>();
  for (let i = 0; i < triggers.length; i += 100) {
    const batch = triggers.slice(i, i + 100);
    const marks = batch.map(() => "?").join(",");
    const planRows = await db.getAllAsync<PlanRow>(
      `SELECT r.ref, r.trigger_ms, r.snooze_ms, r.expires_ms, r.zone,
         o.due_day AS day, o.due_minute AS time, p.revision, p.creation_order,
         CASE WHEN x.occurrence_id IS NULL THEN v.title ELSE x.title END AS title,
         CASE WHEN x.occurrence_id IS NULL THEN v.promise ELSE x.promise END AS promise,
         CASE WHEN x.occurrence_id IS NULL THEN v.reminder_minute ELSE x.reminder_minute END AS reminder_minute,
         CASE WHEN x.occurrence_id IS NULL THEN v.reminder_offset_minutes ELSE x.reminder_offset_minutes END AS reminder_offset_minutes,
         CASE WHEN x.occurrence_id IS NULL THEN v.fixed_ms ELSE x.fixed_ms END AS fixed_ms,
         CASE WHEN COALESCE(c.review_required, 0) = 1 THEN 0
           WHEN x.occurrence_id IS NULL AND v.reminder_review_required = 1 THEN 0
           WHEN x.occurrence_id IS NOT NULL AND x.reminder_review_required = 1 THEN 0
           WHEN x.occurrence_id IS NULL THEN v.reminder_active ELSE x.reminder_active END AS authorized
         FROM plan_reminder_intents r JOIN plan_occurrences o ON o.id = r.ref
         JOIN plans p ON p.id = o.plan_id
         JOIN plan_versions v ON v.id = o.version_id AND v.plan_id = o.plan_id
         LEFT JOIN plan_occurrence_overrides x ON x.occurrence_id = o.id
         LEFT JOIN plan_reminder_choices c ON c.ref = o.id
         WHERE (r.trigger_ms IN (${marks}) OR r.snooze_ms IN (${marks}))
           AND o.outcome IS NULL AND r.expires_ms > ?`,
      ...batch,
      ...batch,
      now,
    );
    for (const row of planRows) plans.set(row.ref, row);
    const transitionRows = await db.getAllAsync<TransitionRow>(
      `SELECT r.ref, r.schedule_id AS id, r.source_day, r.trigger_ms, r.expires_ms, r.zone,
         s.label, s.revision, s.minute, s.weekdays
         FROM transition_reminder_intents r JOIN transition_reminders s ON s.id = r.schedule_id
         WHERE r.trigger_ms IN (${marks}) AND r.expires_ms > ? AND s.enabled = 1 AND s.reminder_review_required = 0`,
      ...batch,
      now,
    );
    for (const row of transitionRows) transitions.set(row.ref, row);
  }
  const found: { target: ReminderGroupTarget; order: number }[] = [];
  for (const row of plans.values()) {
    const trigger = row.snooze_ms ?? row.trigger_ms;
    if (
      !row.authorized ||
      row.zone !== zone ||
      trigger > now ||
      paused(now) ||
      paused(trigger)
    )
      continue;
    const expected = occurrenceReminderIntent({
      ref: row.ref,
      day: row.day,
      time: row.time,
      reminderTime: row.reminder_minute,
      ...(row.reminder_offset_minutes === null
        ? {}
        : { reminderOffsetMinutes: row.reminder_offset_minutes }),
      ...(row.fixed_ms === null ? {} : { fixedInstant: row.fixed_ms }),
    });
    if (
      !expected ||
      expected.trigger !== row.trigger_ms ||
      slots.get(await slotFor(row.ref)) !== trigger
    )
      continue;
    if (Date.now() >= row.expires_ms) continue;
    found.push({
      target: {
        kind: "plan",
        ref: row.ref,
        title: row.title,
        promise: row.promise === 1,
        revision: row.revision,
        trigger,
      },
      order: row.creation_order,
    });
  }
  for (const row of transitions.values()) {
    const trigger = row.trigger_ms;
    if (
      row.zone !== zone ||
      trigger > now ||
      paused(now, "private") ||
      paused(trigger, "private")
    )
      continue;
    if (
      !(row.weekdays & (1 << planWeekday(row.source_day))) ||
      localPlanInstant(row.source_day, row.minute) !== trigger ||
      slots.get(await slotFor(row.ref)) !== trigger
    )
      continue;
    if (Date.now() >= row.expires_ms) continue;
    found.push({
      target: {
        kind: "transition",
        id: row.id,
        label: row.label,
        revision: row.revision,
        trigger,
      },
      order: Number.MAX_SAFE_INTEGER,
    });
  }
  // The daily target never writes a journal entry. Only today's currently
  // reviewed schedule and active practices can open the check-in picker.
  const today = localClock(new Date(now)).day;
  const daily = await db.getFirstAsync<{
    ref: string;
    day: string;
    trigger_ms: number;
    expires_ms: number;
    zone: string;
    revision: number;
    slot_id: string;
    minute: number;
  }>(
    `SELECT r.ref, r.day, r.trigger_ms, r.expires_ms, r.zone, r.revision, s.slot_id, s.minute
     FROM daily_check_in_intents r JOIN daily_check_in s
       ON s.id = 1 AND s.revision = r.revision
     WHERE r.day = ? AND s.enabled = 1 AND s.review_required = 0`,
    today,
  );
  if (
    daily &&
    daily.zone === zone &&
    daily.trigger_ms <= now &&
    Date.now() < daily.expires_ms &&
    daily.ref === dailyCheckInRef(daily.slot_id, today) &&
    localPlanInstant(today, daily.minute) === daily.trigger_ms &&
    slots.get(await slotFor(daily.ref)) === daily.trigger_ms &&
    !paused(now, "private") &&
    !paused(daily.trigger_ms, "private") &&
    (await hasActivePractices(db))
  ) {
    found.push({
      target: {
        kind: "daily_check_in",
        id: "daily-check-in",
        day: today,
        revision: daily.revision,
        trigger: daily.trigger_ms,
      },
      order: Number.MAX_SAFE_INTEGER,
    });
  }
  return found
    .sort(
      (a, b) =>
        Number(b.target.kind === "plan" && b.target.promise) -
          Number(a.target.kind === "plan" && a.target.promise) ||
        a.order - b.order ||
        (a.target.kind === "plan" ? a.target.ref : a.target.id).localeCompare(
          b.target.kind === "plan" ? b.target.ref : b.target.id,
        ),
    )
    .map(({ target }) => target);
}
