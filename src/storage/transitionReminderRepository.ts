import * as Crypto from "expo-crypto";
import type { SQLiteDatabase } from "expo-sqlite";
import { weekdayMask, weekdaysFromMask } from "../features/plans/rules";
import { reminderSafeMutation } from "../runtime/reminders/reminderCoordinator";
import { withProtectedDatabase } from "./database";

export interface TransitionReminderDraft {
  label: string;
  minute: number;
  weekdays: number[];
  enabled: boolean;
}
export interface TransitionReminder extends TransitionReminderDraft {
  id: string;
  revision: number;
  reminderReviewRequired?: boolean;
}
interface ScheduleRow {
  id: string;
  label: string;
  minute: number;
  weekdays: number;
  enabled: number;
  revision: number;
  reminder_review_required: number;
}

function toSchedule(row: ScheduleRow): TransitionReminder {
  return {
    id: row.id,
    label: row.label,
    minute: row.minute,
    weekdays: weekdaysFromMask(row.weekdays),
    enabled: row.enabled === 1,
    revision: row.revision,
    ...(row.enabled && row.reminder_review_required
      ? { reminderReviewRequired: true }
      : {}),
  };
}

function cleanDraft(draft: TransitionReminderDraft): TransitionReminderDraft {
  if (
    !draft ||
    typeof draft.label !== "string" ||
    draft.label.trim().length > 100 ||
    !Number.isInteger(draft.minute) ||
    draft.minute < 0 ||
    draft.minute >= 1440 ||
    !Array.isArray(draft.weekdays) ||
    !draft.weekdays.length ||
    draft.weekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6) ||
    new Set(draft.weekdays).size !== draft.weekdays.length ||
    typeof draft.enabled !== "boolean"
  )
    throw new Error("Invalid transition reminder");
  return {
    ...draft,
    label: draft.label.trim(),
    weekdays: [...draft.weekdays].sort((a, b) => a - b),
  };
}

async function getSchedule(
  db: SQLiteDatabase,
  id: string,
): Promise<TransitionReminder> {
  const row = await db.getFirstAsync<ScheduleRow>(
    "SELECT * FROM transition_reminders WHERE id = ?",
    id,
  );
  if (!row) throw new Error("Transition reminder unavailable");
  return toSchedule(row);
}

async function signature(value: unknown): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    JSON.stringify(value),
  );
}

async function priorCommand(
  db: SQLiteDatabase,
  intentId: string,
  kind: "save" | "delete",
  fingerprint: string,
): Promise<string | null> {
  if (typeof intentId !== "string" || !intentId.length || intentId.length > 200)
    throw new Error("Invalid transition intent");
  const row = await db.getFirstAsync<{
    kind: string;
    fingerprint: string;
    result_id: string;
  }>(
    "SELECT kind, fingerprint, result_id FROM applied_transition_commands WHERE id = ?",
    intentId,
  );
  if (!row) return null;
  if (row.kind !== kind || row.fingerprint !== fingerprint)
    throw new Error("Transition intent already used");
  return row.result_id;
}

async function receipt(
  db: SQLiteDatabase,
  intentId: string,
  kind: "save" | "delete",
  fingerprint: string,
  id: string,
): Promise<void> {
  await db.runAsync(
    "INSERT INTO applied_transition_commands (id, kind, fingerprint, result_id, committed_ms) VALUES (?, ?, ?, ?, ?)",
    intentId,
    kind,
    fingerprint,
    id,
    Date.now(),
  );
}

async function refsForSchedule(
  db: SQLiteDatabase,
  id: string,
): Promise<string[]> {
  const rows = await db.getAllAsync<{ ref: string }>(
    "SELECT ref FROM transition_reminder_intents WHERE schedule_id = ?",
    id,
  );
  return rows.map((row) => row.ref);
}

async function transact<T>(
  db: SQLiteDatabase,
  operation: () => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  await db.withTransactionAsync(async () => {
    result = await operation();
  });
  if (result === undefined)
    throw new Error("Transition transaction unavailable");
  return result;
}

export function listTransitionReminders(): Promise<TransitionReminder[]> {
  return withProtectedDatabase(async (db) => {
    const rows = await db.getAllAsync<ScheduleRow>(
      "SELECT * FROM transition_reminders ORDER BY created_ms, id",
    );
    return rows.map(toSchedule);
  });
}

export function saveTransitionReminder(
  draft: TransitionReminderDraft,
  intentId: string,
  existing?: { id: string; revision: number },
  reviewConfirmed = false,
): Promise<TransitionReminder> {
  return withProtectedDatabase(async (db) => {
    const clean = cleanDraft(draft);
    const fingerprint = await signature(
      reviewConfirmed
        ? [clean, existing ?? null, { reviewConfirmed: true }]
        : [clean, existing ?? null],
    );
    const prior = await priorCommand(db, intentId, "save", fingerprint);
    if (prior) return getSchedule(db, prior);
    const old = existing ? await getSchedule(db, existing.id) : null;
    if (
      existing &&
      (!Number.isSafeInteger(existing.revision) ||
        old?.revision !== existing.revision)
    )
      throw new Error("Transition reminder changed. Reload before editing.");
    const scheduleChanged =
      !!old &&
      ((!!old.reminderReviewRequired && reviewConfirmed) ||
        old.minute !== clean.minute ||
        old.enabled !== clean.enabled ||
        weekdayMask(old.weekdays) !== weekdayMask(clean.weekdays));
    const targets =
      old && scheduleChanged ? await refsForSchedule(db, old.id) : [];
    return reminderSafeMutation(
      db,
      () =>
        transact(db, async () => {
          const id = old?.id ?? Crypto.randomUUID();
          const now = Date.now();
          if (old) {
            if (scheduleChanged)
              await db.runAsync(
                "DELETE FROM transition_reminder_intents WHERE schedule_id = ?",
                id,
              );
            await db.runAsync(
              "UPDATE transition_reminders SET label = ?, minute = ?, weekdays = ?, enabled = ?, reminder_review_required = ?, revision = revision + 1, updated_ms = ? WHERE id = ?",
              clean.label,
              clean.minute,
              weekdayMask(clean.weekdays),
              clean.enabled ? 1 : 0,
              clean.enabled && old.reminderReviewRequired && !reviewConfirmed
                ? 1
                : 0,
              now,
              id,
            );
          } else {
            await db.runAsync(
              "INSERT INTO transition_reminders (id, label, minute, weekdays, enabled, revision, created_ms, updated_ms) VALUES (?, ?, ?, ?, ?, 1, ?, ?)",
              id,
              clean.label,
              clean.minute,
              weekdayMask(clean.weekdays),
              clean.enabled ? 1 : 0,
              now,
              now,
            );
          }
          await receipt(db, intentId, "save", fingerprint, id);
          return getSchedule(db, id);
        }),
      targets,
    );
  });
}

export function deleteTransitionReminder(
  id: string,
  revision: number,
  intentId: string,
): Promise<void> {
  return withProtectedDatabase(async (db) => {
    const fingerprint = await signature([id, revision]);
    if (await priorCommand(db, intentId, "delete", fingerprint)) return;
    const old = await getSchedule(db, id);
    if (!Number.isSafeInteger(revision) || old.revision !== revision)
      throw new Error("Transition reminder changed. Reload before deleting.");
    const targets = await refsForSchedule(db, id);
    await reminderSafeMutation(
      db,
      () =>
        transact(db, async () => {
          await db.runAsync(
            "DELETE FROM transition_reminders WHERE id = ?",
            id,
          );
          await receipt(db, intentId, "delete", fingerprint, id);
          return true;
        }),
      targets,
    );
  });
}
