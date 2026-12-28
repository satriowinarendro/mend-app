import type { SQLiteDatabase } from "expo-sqlite";

const V1 = `CREATE TABLE fixture (
  id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL
);`;

const V2 = `
CREATE TABLE preferences (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  setup_complete INTEGER NOT NULL DEFAULT 0 CHECK (setup_complete IN (0, 1))
);
INSERT INTO preferences (id, setup_complete) VALUES (1, 0);
CREATE TABLE discovery_preferences (
  key TEXT PRIMARY KEY CHECK (key IN ('trust','connection','communication','consistency','teamwork','strengthen'))
);
CREATE TABLE practice_selections (
  id TEXT PRIMARY KEY,
  sort_order INTEGER NOT NULL UNIQUE,
  reason TEXT, behavior TEXT, cue TEXT, response TEXT
);
CREATE TABLE practice_periods (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL REFERENCES practice_selections(id),
  slot INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 2),
  start_day TEXT NOT NULL, start_ms INTEGER NOT NULL, start_zone TEXT NOT NULL,
  start_offset INTEGER NOT NULL,
  end_day TEXT, end_ms INTEGER, end_zone TEXT, end_offset INTEGER,
  CHECK ((end_ms IS NULL AND end_day IS NULL AND end_zone IS NULL AND end_offset IS NULL)
    OR (end_ms IS NOT NULL AND end_day IS NOT NULL AND end_zone IS NOT NULL AND end_offset IS NOT NULL AND end_ms >= start_ms))
);
CREATE UNIQUE INDEX open_practice_slot ON practice_periods(slot) WHERE end_ms IS NULL;
CREATE UNIQUE INDEX open_practice_id ON practice_periods(practice_id) WHERE end_ms IS NULL;
CREATE INDEX practice_period_history ON practice_periods(practice_id, start_ms);
CREATE TABLE pauses (
  scope TEXT PRIMARY KEY CHECK (scope IN ('contact', 'full')),
  start_ms INTEGER NOT NULL, end_ms INTEGER,
  CHECK (end_ms IS NULL OR end_ms > start_ms)
);
CREATE TABLE day_choices (
  day TEXT PRIMARY KEY,
  day_type TEXT CHECK (day_type IN ('office', 'home')),
  rest INTEGER NOT NULL CHECK (rest IN (0, 1))
);`;

const V3 = `
CREATE TABLE plans (
  id TEXT PRIMARY KEY,
  creation_order INTEGER NOT NULL UNIQUE,
  created_ms INTEGER NOT NULL,
  updated_ms INTEGER NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0)
);
CREATE TABLE plan_versions (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL REFERENCES plans(id),
  source_start TEXT,
  source_end TEXT,
  active INTEGER NOT NULL CHECK (active IN (0, 1)),
  skip_first INTEGER NOT NULL DEFAULT 0 CHECK (skip_first IN (0, 1)),
  include_start INTEGER NOT NULL DEFAULT 0 CHECK (include_start IN (0, 1)),
  anchor_day TEXT,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  due_minute INTEGER CHECK (due_minute BETWEEN 0 AND 1439),
  weekdays INTEGER NOT NULL CHECK (weekdays BETWEEN 0 AND 127),
  promise INTEGER NOT NULL CHECK (promise IN (0, 1)),
  reminder_minute INTEGER CHECK (reminder_minute BETWEEN 0 AND 1439),
  fixed_ms INTEGER,
  zone TEXT,
  next_source_day TEXT,
  UNIQUE (id, plan_id),
  CHECK (source_end IS NULL OR (source_start IS NOT NULL AND source_end > source_start)),
  CHECK (anchor_day IS NOT NULL OR (due_minute IS NULL AND weekdays = 0 AND reminder_minute IS NULL)),
  CHECK ((fixed_ms IS NULL AND zone IS NULL) OR (fixed_ms IS NOT NULL AND zone IS NOT NULL))
);
CREATE INDEX active_plan_versions ON plan_versions(plan_id, active, source_start);
CREATE TABLE plan_occurrences (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL REFERENCES plans(id),
  version_id TEXT NOT NULL,
  source_day TEXT,
  source_key TEXT NOT NULL,
  due_day TEXT,
  due_minute INTEGER CHECK (due_minute BETWEEN 0 AND 1439),
  addressed INTEGER NOT NULL DEFAULT 0 CHECK (addressed IN (0, 1)),
  outcome TEXT CHECK (outcome IN ('kept', 'changed', 'missed', 'cancelled')),
  outcome_ms INTEGER,
  FOREIGN KEY (version_id, plan_id) REFERENCES plan_versions(id, plan_id),
  UNIQUE (plan_id, source_key),
  CHECK ((outcome IS NULL AND outcome_ms IS NULL) OR (outcome IS NOT NULL AND outcome_ms IS NOT NULL))
);
CREATE INDEX plan_occurrence_source ON plan_occurrences(plan_id, source_day);
CREATE INDEX plan_occurrence_due ON plan_occurrences(due_day, outcome, due_minute);
CREATE TABLE plan_occurrence_overrides (
  occurrence_id TEXT PRIMARY KEY REFERENCES plan_occurrences(id) ON DELETE CASCADE,
  day TEXT,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  due_minute INTEGER CHECK (due_minute BETWEEN 0 AND 1439),
  weekdays INTEGER NOT NULL CHECK (weekdays BETWEEN 0 AND 127),
  promise INTEGER NOT NULL CHECK (promise IN (0, 1)),
  reminder_minute INTEGER CHECK (reminder_minute BETWEEN 0 AND 1439),
  fixed_ms INTEGER,
  zone TEXT,
  CHECK (day IS NOT NULL OR (due_minute IS NULL AND weekdays = 0 AND reminder_minute IS NULL)),
  CHECK ((fixed_ms IS NULL AND zone IS NULL) OR (fixed_ms IS NOT NULL AND zone IS NOT NULL))
);
CREATE TABLE applied_plan_commands (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('create', 'edit', 'outcome')),
  fingerprint TEXT NOT NULL,
  result_ref TEXT NOT NULL REFERENCES plan_occurrences(id),
  committed_ms INTEGER NOT NULL
);`;

export async function migrateDatabase(
  db: SQLiteDatabase,
  initialize: boolean,
): Promise<void> {
  const version = (
    await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version")
  )?.user_version;
  if (version === 3) return;
  if (version !== 2 && version !== 1 && !(version === 0 && initialize)) {
    throw new Error("Storage recovery required");
  }
  await db.withTransactionAsync(async () => {
    if (version === 0) {
      await db.execAsync(V1);
      await db.execAsync("PRAGMA user_version = 1");
    }
    // Verify the existing foundation before advancing its schema version.
    await db.getFirstAsync("SELECT count(*) FROM fixture");
    if (version === 2) {
      const preferences = await db.getFirstAsync<{ setup_complete: number }>(
        "SELECT setup_complete FROM preferences WHERE id = 1",
      );
      if (!preferences || ![0, 1].includes(preferences.setup_complete))
        throw new Error("Storage recovery required");
      await db.getFirstAsync("SELECT count(*) FROM practice_periods");
      await db.getFirstAsync("SELECT count(*) FROM day_choices");
      await db.getFirstAsync("SELECT count(*) FROM pauses");
      await db.getFirstAsync("SELECT count(*) FROM discovery_preferences");
      await db.getFirstAsync("SELECT count(*) FROM practice_selections");
    }
    if (version !== 2) {
      await db.execAsync(V2);
      await db.execAsync("PRAGMA user_version = 2");
    }
    await db.execAsync(V3);
    await db.execAsync("PRAGMA user_version = 3");
    const integrity = await db.getFirstAsync<{ integrity_check: string }>(
      "PRAGMA integrity_check",
    );
    const foreignKeys = await db.getAllAsync("PRAGMA foreign_key_check");
    if (integrity?.integrity_check !== "ok" || foreignKeys.length) {
      throw new Error("Storage integrity check failed");
    }
  });
}
