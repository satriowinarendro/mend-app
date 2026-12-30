import * as Crypto from "expo-crypto";
import { reminderSafeMutation } from "../runtime/reminders/reminderCoordinator";
import { withProtectedDatabase } from "./database";
import type { DailyCheckInRow } from "./dailyCheckInExpansion";

export interface DailyCheckInPreference {
  enabled: boolean;
  minute: number;
  reviewed: boolean;
}

export const DEFAULT_DAILY_CHECK_IN_MINUTE = 18 * 60;

export function readDailyCheckIn(): Promise<DailyCheckInPreference> {
  return withProtectedDatabase(async (db) => {
    const row = await db.getFirstAsync<DailyCheckInRow>(
      "SELECT * FROM daily_check_in WHERE id = 1",
    );
    return {
      enabled: row?.enabled === 1,
      minute: row?.minute ?? DEFAULT_DAILY_CHECK_IN_MINUTE,
      reviewed: !row?.review_required,
    };
  });
}

/** Explicit save reviews an imported preference. It never requests OS access. */
export function saveDailyCheckIn(input: {
  enabled: boolean;
  minute: number;
}): Promise<void> {
  return withProtectedDatabase(async (db) => {
    if (
      !input ||
      typeof input.enabled !== "boolean" ||
      !Number.isInteger(input.minute) ||
      input.minute < 0 ||
      input.minute >= 1440
    )
      throw new Error("Invalid daily check-in");
    const old = await db.getFirstAsync<DailyCheckInRow>(
      "SELECT * FROM daily_check_in WHERE id = 1",
    );
    if (
      old &&
      old.minute === input.minute &&
      old.enabled === Number(input.enabled) &&
      !old.review_required
    )
      return;
    const refs = await db.getAllAsync<{ ref: string }>(
      "SELECT ref FROM daily_check_in_intents",
    );
    await reminderSafeMutation(
      db,
      async () => {
        await db.withTransactionAsync(async () => {
          await db.runAsync("DELETE FROM daily_check_in_intents");
          await db.runAsync(
            `INSERT OR REPLACE INTO daily_check_in
           (id, slot_id, minute, enabled, review_required, revision) VALUES (1, ?, ?, ?, 0, ?)`,
            old?.slot_id ?? Crypto.randomUUID(),
            input.minute,
            Number(input.enabled),
            (old?.revision ?? 0) + 1,
          );
        });
        return true;
      },
      refs.map((row) => row.ref),
    );
  });
}
