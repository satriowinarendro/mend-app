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

export async function migrateDatabase(
  db: SQLiteDatabase,
  initialize: boolean,
): Promise<void> {
  const version = (
    await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version")
  )?.user_version;
  if (version === 2) return;
  if (version !== 1 && !(version === 0 && initialize)) {
    throw new Error("Storage recovery required");
  }
  await db.withTransactionAsync(async () => {
    if (version === 0) {
      await db.execAsync(V1);
      await db.execAsync("PRAGMA user_version = 1");
    }
    // Verify the existing foundation before advancing its schema version.
    await db.getFirstAsync("SELECT count(*) FROM fixture");
    await db.execAsync(V2);
    await db.execAsync("PRAGMA user_version = 2");
    const integrity = await db.getFirstAsync<{ integrity_check: string }>(
      "PRAGMA integrity_check",
    );
    const foreignKeys = await db.getAllAsync("PRAGMA foreign_key_check");
    if (integrity?.integrity_check !== "ok" || foreignKeys.length) {
      throw new Error("Storage integrity check failed");
    }
  });
}
