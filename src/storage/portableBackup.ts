import type { SQLiteDatabase } from "expo-sqlite";
import * as Crypto from "expo-crypto";
import { noteSearchKey, noteTagKey } from "../features/notes/search";
import { localClock } from "../features/today/rules";
import {
  PORTABLE_SCHEMA,
  PORTABLE_COLLECTIONS,
  PORTABLE_MAX_BYTES,
  PORTABLE_MAX_ROWS,
  type PortableCollection,
  type PortableRecords,
  type PortableRow,
} from "./portableSchema";
import {
  exactKeys,
  invalidBackup,
  isObject,
  parseUniqueJson,
  utf8ByteLength,
  validateRecords,
} from "./portableValidation";

export { PORTABLE_MAX_BYTES, PORTABLE_MAX_ROWS };
export type { PortableCollection, PortableRecords, PortableRow };
export interface PortableBackup {
  format: "mend-backup";
  version: 1;
  exportedAt: string;
  records: PortableRecords;
}
export interface DestinationSafety {
  pauses: {
    scope: "contact" | "full";
    start_ms: number;
    end_ms: number | null;
  }[];
  restDays: string[];
}
function validTimestamp(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
  )
    return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString() === value;
}
function validateBackup(value: unknown): PortableBackup {
  if (!isObject(value)) return invalidBackup();
  exactKeys(value, ["format", "version", "exportedAt", "records"]);
  if (
    value.format !== "mend-backup" ||
    value.version !== 1 ||
    !validTimestamp(value.exportedAt)
  )
    return invalidBackup();
  // Earlier v1 backups predate daily check-ins and have no such collection.
  const records =
    isObject(value.records) && !("daily_check_in" in value.records)
      ? { ...value.records, daily_check_in: [] }
      : value.records;
  validateRecords(records);
  return { ...value, records } as unknown as PortableBackup;
}
export function decodePortableBackup(text: string): PortableBackup {
  return validateBackup(parseUniqueJson(text));
}
export function encodePortableBackup(snapshot: PortableBackup): string {
  validateBackup(snapshot);
  const text = JSON.stringify(snapshot);
  if (utf8ByteLength(text) > PORTABLE_MAX_BYTES)
    throw new Error("Backup exceeds supported limits");
  return text;
}
const quoted = (name: string) => '"' + name + '"';
function columns(name: PortableCollection): string[] {
  return Object.keys(PORTABLE_SCHEMA[name].fields);
}
async function readRecords(db: SQLiteDatabase): Promise<PortableRecords> {
  let count = 0,
    size = 0;
  for (const name of PORTABLE_COLLECTIONS) {
    const byteCount = columns(name)
      .map((c) => `COALESCE(length(CAST(${quoted(c)} AS BLOB)), 0)`)
      .join(" + ");
    const row = await db.getFirstAsync<{ count: number; bytes: number | null }>(
      `SELECT count(*) AS count, sum(${byteCount}) AS bytes FROM ${name}`,
    );
    count += row?.count ?? 0;
    size += row?.bytes ?? 0;
    if (count > PORTABLE_MAX_ROWS || size > PORTABLE_MAX_BYTES)
      throw new Error("Backup exceeds supported limits");
  }
  const records = {} as PortableRecords;
  for (const name of PORTABLE_COLLECTIONS) {
    records[name] = await db.getAllAsync<PortableRow>(
      `SELECT ${columns(name).map(quoted).join(", ")} FROM ${name} ORDER BY ${PORTABLE_SCHEMA[name].order}`,
    );
  }
  return validateRecords(records);
}
export async function readPortableSnapshot(
  db: SQLiteDatabase,
): Promise<PortableBackup> {
  let records: PortableRecords | undefined;
  await db.withTransactionAsync(async () => {
    records = await readRecords(db);
  });
  if (!records) return invalidBackup();
  const snapshot: PortableBackup = {
    format: "mend-backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    records,
  };
  encodePortableBackup(snapshot);
  return snapshot;
}
export async function readDestinationSafety(
  db: SQLiteDatabase,
  nowMs = Date.now(),
): Promise<DestinationSafety> {
  const pauses = await db.getAllAsync<DestinationSafety["pauses"][number]>(
    "SELECT scope, start_ms, end_ms FROM pauses WHERE end_ms IS NULL OR end_ms > ? ORDER BY scope",
    nowMs,
  );
  const today = localClock(new Date(nowMs)).day;
  const rest = await db.getFirstAsync<{ rest: number }>(
    "SELECT rest FROM day_choices WHERE day = ?",
    today,
  );
  return { pauses, restDays: rest?.rest === 1 ? [today] : [] };
}
function withDestinationSafety(
  records: PortableRecords,
  safety: DestinationSafety,
): PortableRecords {
  const result = {
    ...records,
    pauses: records.pauses.map((r) => ({ ...r })),
    day_choices: records.day_choices.map((r) => ({ ...r })),
  };
  for (const p of safety.pauses) {
    const existing = result.pauses.find((r) => r.scope === p.scope);
    if (!existing) result.pauses.push({ ...p });
    else {
      existing.start_ms = Math.min(existing.start_ms as number, p.start_ms);
      existing.end_ms =
        existing.end_ms === null || p.end_ms === null
          ? null
          : Math.max(existing.end_ms as number, p.end_ms);
    }
  }
  for (const day of safety.restDays) {
    const existing = result.day_choices.find((r) => r.day === day);
    if (existing) existing.rest = 1;
    else result.day_choices.push({ day, day_type: null, rest: 1 });
  }
  return result;
}
function canonical(records: PortableRecords): string {
  return JSON.stringify(
    PORTABLE_COLLECTIONS.map((name) =>
      records[name]
        .map((row) => JSON.stringify(columns(name).map((key) => row[key])))
        .sort(),
    ),
  );
}
async function insertRow(
  db: SQLiteDatabase,
  name: PortableCollection,
  row: PortableRow,
): Promise<void> {
  const fields = columns(name),
    values = fields.map((key) => row[key]);
  const add = (key: string, value: string | number | null) => {
    fields.push(key);
    values.push(value);
  };
  if (name === "daily_check_in") {
    add("slot_id", Crypto.randomUUID());
    add("review_required", row.enabled === 1 ? 1 : 0);
  } else if (name === "plan_versions") {
    add(
      "next_source_day",
      row.active === 1 && row.promise === 1 && row.weekdays !== 0
        ? row.source_start
        : null,
    );
    add("reminder_review_required", row.reminder_active === 1 ? 1 : 0);
  } else if (
    name === "plan_occurrence_overrides" ||
    name === "transition_reminders"
  ) {
    add(
      "reminder_review_required",
      row[name === "transition_reminders" ? "enabled" : "reminder_active"] === 1
        ? 1
        : 0,
    );
  } else if (name === "plan_reminder_choices") add("review_required", 1);
  else if (name === "notes") {
    add(
      "search_title",
      row.title === null ? null : noteSearchKey(row.title as string),
    );
    add(
      "search_category",
      row.category === null ? null : noteSearchKey(row.category as string),
    );
  } else if (name === "note_blocks")
    add(
      "search_text",
      row.kind === "answer" ? null : noteSearchKey(row.body as string),
    );
  else if (name === "note_tags")
    add("tag_key", noteTagKey(row.label as string));
  await db.runAsync(
    `INSERT INTO ${name} (${fields.map(quoted).join(", ")}) VALUES (${fields.map(() => "?").join(", ")})`,
    ...values,
  );
  if (name === "note_blocks")
    await db.runAsync("INSERT INTO journal_block_ids (id) VALUES (?)", row.id);
  if (name === "assessments")
    await db.runAsync(
      "INSERT INTO assessment_revisions (practice_id, end_day, revision) VALUES (?, ?, ?)",
      row.practice_id,
      row.end_day,
      row.revision,
    );
}
export async function stagePortableBackup(
  db: SQLiteDatabase,
  decoded: PortableBackup,
  safety: DestinationSafety,
): Promise<void> {
  const owned = JSON.parse(encodePortableBackup(decoded)) as PortableBackup;
  const records = withDestinationSafety(owned.records, safety);
  encodePortableBackup({ ...owned, records });
  await db.withTransactionAsync(async () => {
    for (const name of PORTABLE_COLLECTIONS) {
      const row = await db.getFirstAsync<{ n: number }>(
        `SELECT count(*) AS n FROM ${name}`,
      );
      if (row?.n !== (name === "preferences" ? 1 : 0))
        throw new Error("Candidate is not empty");
    }
    const pref = await db.getFirstAsync<{ setup_complete: number }>(
      "SELECT setup_complete FROM preferences WHERE id = 1",
    );
    if (pref?.setup_complete !== 0) throw new Error("Candidate is not empty");
    await db.runAsync("DELETE FROM preferences WHERE id = 1");
    for (const name of PORTABLE_COLLECTIONS)
      for (const row of records[name]) await insertRow(db, name, row);
    const integrity = await db.getFirstAsync<{ integrity_check: string }>(
      "PRAGMA integrity_check",
    );
    const foreign = await db.getAllAsync("PRAGMA foreign_key_check");
    if (integrity?.integrity_check !== "ok" || foreign.length)
      throw new Error("Candidate verification failed");
    if (canonical(await readRecords(db)) !== canonical(records))
      throw new Error("Candidate verification failed");
  });
}
