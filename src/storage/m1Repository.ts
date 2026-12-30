import type { SQLiteDatabase } from "expo-sqlite";
import * as Crypto from "expo-crypto";
import {
  DISCOVERY_KEYS,
  DiscoveryKey,
  M1Command,
  M1State,
  PracticeContext,
  PauseScope,
  DayChoice,
} from "../features/practices/types";
import { getPractice } from "../features/practices/catalog";
import { localClock, pauseStatus } from "../features/today/rules";
import { withProtectedDatabase } from "./database";
import { reminderSafeMutation } from "../runtime/reminders/reminderCoordinator";
import { hasActivePractices } from "./dailyCheckInExpansion";

export type {
  DiscoveryKey,
  M1Command,
  M1State,
  PracticeContext,
  Pause,
  PauseScope,
  DayChoice,
  DayType,
} from "../features/practices/types";

interface SelectionRow {
  id: string;
  reason: string | null;
  behavior: string | null;
  cue: string | null;
  response: string | null;
}
interface PeriodRow {
  id: string;
  practice_id: string;
  slot: number;
}
interface PauseRow {
  scope: PauseScope;
  start_ms: number;
  end_ms: number | null;
}
interface DayRow {
  day: string;
  day_type: DayChoice["dayType"];
  rest: number;
}

async function openPeriods(db: SQLiteDatabase): Promise<PeriodRow[]> {
  return db.getAllAsync<PeriodRow>(
    "SELECT id, practice_id, slot FROM practice_periods WHERE end_ms IS NULL ORDER BY slot",
  );
}

async function readState(db: SQLiteDatabase, now: Date): Promise<M1State> {
  const preferences = await db.getFirstAsync<{ setup_complete: number }>(
    "SELECT setup_complete FROM preferences WHERE id = 1",
  );
  if (!preferences) throw new Error("Storage recovery required");
  const discovery = await db.getAllAsync<{ key: DiscoveryKey }>(
    "SELECT key FROM discovery_preferences ORDER BY key",
  );
  const selections = await db.getAllAsync<SelectionRow>(
    "SELECT id, reason, behavior, cue, response FROM practice_selections ORDER BY sort_order, id",
  );
  const periods = await openPeriods(db);
  const activeIds = periods.map((period) => period.practice_id);
  const contexts: Record<string, PracticeContext> = {};
  for (const row of selections) {
    const context: PracticeContext = {};
    if (row.reason !== null) context.reason = row.reason;
    if (row.behavior !== null) context.behavior = row.behavior;
    if (row.cue !== null) context.cue = row.cue;
    if (row.response !== null) context.response = row.response;
    contexts[row.id] = context;
  }
  const pauseRows = await db.getAllAsync<PauseRow>(
    "SELECT scope, start_ms, end_ms FROM pauses",
  );
  const pauses: M1State["pauses"] = {};
  for (const row of pauseRows) {
    pauses[row.scope] = {
      scope: row.scope,
      startedAt: row.start_ms,
      endsAt: row.end_ms,
    };
  }
  const day = localClock(now).day;
  const row = await db.getFirstAsync<DayRow>(
    "SELECT day, day_type, rest FROM day_choices WHERE day = ?",
    day,
  );
  return {
    calendarDay: day,
    setupComplete: preferences.setup_complete === 1,
    discovery: discovery.map((item) => item.key),
    activeIds,
    savedIds: selections
      .filter((item) => !activeIds.includes(item.id))
      .map((item) => item.id),
    contexts,
    pauses,
    dayChoice: row
      ? { day: row.day, dayType: row.day_type, rest: row.rest === 1 }
      : null,
  };
}

function requirePractice(id: string) {
  const practice = getPractice(id);
  if (!practice) throw new Error("Unknown practice");
  return practice;
}

function cleanContext(context: PracticeContext): Required<{
  [K in keyof PracticeContext]: string | null;
}> {
  const clean = (value: unknown): string | null => {
    if (value === undefined || value === null || value === "") return null;
    if (typeof value !== "string" || value.length > 1024)
      throw new Error("Invalid practice context");
    return value.trim() || null;
  };
  if (
    !context ||
    typeof context !== "object" ||
    Object.keys(context).some(
      (key) => !["reason", "behavior", "cue", "response"].includes(key),
    )
  ) {
    throw new Error("Invalid practice context");
  }
  return {
    reason: clean(context.reason),
    behavior: clean(context.behavior),
    cue: clean(context.cue),
    response: clean(context.response),
  };
}

async function ensureSelection(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync(
    `INSERT OR IGNORE INTO practice_selections (id, sort_order)
     SELECT ?, COALESCE(MAX(sort_order), -1) + 1 FROM practice_selections`,
    id,
  );
}

async function replaceDiscovery(
  db: SQLiteDatabase,
  keys: DiscoveryKey[],
): Promise<void> {
  if (
    !Array.isArray(keys) ||
    new Set(keys).size !== keys.length ||
    keys.some((key) => !DISCOVERY_KEYS.includes(key))
  ) {
    throw new Error("Invalid discovery");
  }
  await db.runAsync("DELETE FROM discovery_preferences");
  for (const key of keys) {
    await db.runAsync(
      "INSERT INTO discovery_preferences (key) VALUES (?)",
      key,
    );
  }
}

async function executeCommand(
  db: SQLiteDatabase,
  command: M1Command,
  now: Date,
): Promise<void> {
  const clock = localClock(now);
  switch (command.type) {
    case "completeSetup":
      await db.runAsync(
        "UPDATE preferences SET setup_complete = 1 WHERE id = 1",
      );
      return;
    case "setDiscovery": {
      await replaceDiscovery(db, command.keys);
      return;
    }
    case "setPractices": {
      if (
        !Array.isArray(command.ids) ||
        command.ids.length > 3 ||
        new Set(command.ids).size !== command.ids.length
      )
        throw new Error("Invalid practice slots");
      const periods = await openPeriods(db);
      const active = periods.map((period) => period.practice_id);
      if (
        !Array.isArray(command.expectedActiveIds) ||
        JSON.stringify(active) !== JSON.stringify(command.expectedActiveIds)
      ) {
        throw new Error("Practice selection changed");
      }
      if (
        active.some((id, slot) => command.ids[slot] !== id) &&
        command.confirmed !== true
      ) {
        throw new Error("Practice replacement requires confirmation");
      }
      const state = await readState(db, now);
      if (command.discovery !== undefined) {
        if (state.setupComplete || !command.ids.length) {
          throw new Error("Setup already completed or no practice selected");
        }
        await replaceDiscovery(db, command.discovery);
      }
      const safety = pauseStatus(state.pauses, state.dayChoice, now);
      for (const id of command.ids) {
        const practice = requirePractice(id);
        if (
          !active.includes(id) &&
          practice.scope === "connection" &&
          (safety.contactPaused || safety.fullPaused || safety.rest)
        ) {
          throw new Error("Practice unavailable during pause");
        }
      }
      // Reject clock regression before closing any historical period.
      const latest = await db.getFirstAsync<{ latest: number | null }>(
        "SELECT MAX(COALESCE(end_ms, start_ms)) AS latest FROM practice_periods",
      );
      if (latest?.latest != null && latest.latest > now.getTime())
        throw new Error("Clock changed");
      const unchanged = (period: PeriodRow) =>
        command.ids[period.slot] === period.practice_id;
      for (const period of periods.filter((item) => !unchanged(item))) {
        await db.runAsync(
          "UPDATE practice_periods SET end_day = ?, end_ms = ?, end_zone = ?, end_offset = ? WHERE id = ? AND end_ms IS NULL",
          clock.day,
          now.getTime(),
          clock.zone,
          clock.offsetMinutes,
          period.id,
        );
      }
      for (const [slot, id] of command.ids.entries()) {
        if (
          periods.some(
            (period) => period.slot === slot && period.practice_id === id,
          )
        )
          continue;
        await ensureSelection(db, id);
        await db.runAsync(
          `INSERT INTO practice_periods (id, practice_id, slot, start_day, start_ms, start_zone, start_offset)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          Crypto.randomUUID(),
          id,
          slot,
          clock.day,
          now.getTime(),
          clock.zone,
          clock.offsetMinutes,
        );
      }
      if (command.ids.length) {
        await db.runAsync(
          "UPDATE preferences SET setup_complete = 1 WHERE id = 1",
        );
      }
      return;
    }
    case "saveForLater": {
      const practice = requirePractice(command.id);
      const state = await readState(db, now);
      const safety = pauseStatus(state.pauses, state.dayChoice, now);
      if (
        practice.scope === "connection" &&
        (safety.contactPaused || safety.fullPaused || safety.rest)
      ) {
        throw new Error("Practice unavailable during pause");
      }
      await ensureSelection(db, command.id);
      return;
    }
    case "setPracticeContext": {
      requirePractice(command.id);
      const context = cleanContext(command.context);
      const result = await db.runAsync(
        "UPDATE practice_selections SET reason = ?, behavior = ?, cue = ?, response = ? WHERE id = ?",
        context.reason,
        context.behavior,
        context.cue,
        context.response,
        command.id,
      );
      if (!result.changes) throw new Error("Practice not selected");
      return;
    }
    case "setPause":
      if (
        !["contact", "full"].includes(command.scope) ||
        (command.endsAt !== null &&
          (!Number.isSafeInteger(command.endsAt) ||
            command.endsAt <= now.getTime()))
      ) {
        throw new Error("Invalid pause");
      }
      await db.runAsync(
        "INSERT OR REPLACE INTO pauses (scope, start_ms, end_ms) VALUES (?, ?, ?)",
        command.scope,
        now.getTime(),
        command.endsAt,
      );
      return;
    case "endPause":
      if (!["contact", "full"].includes(command.scope))
        throw new Error("Invalid pause");
      await db.runAsync("DELETE FROM pauses WHERE scope = ?", command.scope);
      return;
    case "setDayChoice":
      if (
        command.day !== clock.day ||
        ![null, "office", "home"].includes(command.dayType) ||
        typeof command.rest !== "boolean"
      )
        throw new Error("Invalid day choice");
      await db.runAsync(
        "INSERT OR REPLACE INTO day_choices (day, day_type, rest) VALUES (?, ?, ?)",
        command.day,
        command.dayType,
        command.rest ? 1 : 0,
      );
      return;
    default:
      throw new Error("Unknown command");
  }
}

export function readM1State(): Promise<M1State> {
  return withProtectedDatabase((db) => readState(db, new Date()));
}

export function applyM1Command(command: M1Command): Promise<M1State> {
  return withProtectedDatabase(async (db) => {
    const now = new Date();
    let state: M1State | undefined;
    const apply = async () => {
      await db.withTransactionAsync(async () => {
        await executeCommand(db, command, now);
        state = await readState(db, now);
      });
      return true;
    };
    if (command.type === "setPractices") {
      const hadPractices = await hasActivePractices(db);
      const willHavePractices =
        Array.isArray(command.ids) && command.ids.length > 0;
      if (hadPractices !== willHavePractices) {
        const refs = await db.getAllAsync<{ ref: string }>(
          "SELECT ref FROM daily_check_in_intents",
        );
        await reminderSafeMutation(
          db,
          apply,
          refs.map((row) => row.ref),
        );
      } else await apply();
    } else if (
      command.type === "setPause" ||
      command.type === "endPause" ||
      command.type === "setDayChoice"
    ) {
      await reminderSafeMutation(db, apply, "all");
    } else {
      await apply();
    }
    if (!state) throw new Error("Storage state unavailable");
    return state;
  });
}
