import type { SQLiteDatabase } from "expo-sqlite";
import { noteSearchKey } from "../features/notes/search";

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

// Journal identities are independent of the dates on which they are edited.
const V4 = `
CREATE TABLE notes (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('ordinary', 'journal')),
  day TEXT NOT NULL,
  zone TEXT NOT NULL,
  creation_order INTEGER NOT NULL UNIQUE,
  created_ms INTEGER NOT NULL,
  updated_ms INTEGER NOT NULL,
  last_writing_ms INTEGER,
  revision INTEGER NOT NULL CHECK (revision > 0),
  archived_ms INTEGER,
  pinned_ms INTEGER,
  show_on_today INTEGER NOT NULL DEFAULT 0 CHECK (show_on_today IN (0, 1)),
  title TEXT,
  category TEXT,
  CHECK (show_on_today = 0 OR (pinned_ms IS NOT NULL AND archived_ms IS NULL))
);
CREATE UNIQUE INDEX journal_day ON notes(day) WHERE kind = 'journal';
CREATE INDEX notes_history ON notes(archived_ms, day DESC, id);
CREATE TABLE note_blocks (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  kind TEXT NOT NULL CHECK (kind IN ('text', 'prompt', 'marker', 'answer')),
  body TEXT,
  prompt_id TEXT,
  template_id TEXT,
  practice_id TEXT,
  practice_label TEXT,
  question_version INTEGER,
  question TEXT,
  answer_key TEXT,
  answer_label TEXT,
  answered_ms INTEGER,
  created_ms INTEGER NOT NULL,
  updated_ms INTEGER NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  UNIQUE (note_id, position),
  CHECK (
    (kind = 'text' AND body IS NOT NULL AND prompt_id IS NULL AND template_id IS NULL
      AND practice_id IS NULL AND practice_label IS NULL AND question_version IS NULL
      AND question IS NULL AND answer_key IS NULL AND answer_label IS NULL AND answered_ms IS NULL)
    OR (kind = 'prompt' AND body IS NOT NULL AND prompt_id IS NOT NULL
      AND practice_id IS NULL AND practice_label IS NULL AND question_version IS NULL
      AND question IS NULL AND answer_key IS NULL AND answer_label IS NULL AND answered_ms IS NULL)
    OR (kind = 'marker' AND body IS NOT NULL AND prompt_id IS NULL AND template_id IS NULL
      AND practice_id IS NULL AND practice_label IS NULL AND question_version IS NULL
      AND question IS NULL AND answer_key IS NULL AND answer_label IS NULL AND answered_ms IS NULL)
    OR (kind = 'answer' AND body IS NULL AND prompt_id IS NULL AND template_id IS NULL
      AND practice_id IS NOT NULL AND practice_label IS NOT NULL
      AND question_version IS NOT NULL AND question_version > 0
      AND question IS NOT NULL AND answer_key IS NOT NULL AND answer_label IS NOT NULL
      AND answered_ms IS NOT NULL)
  )
);
CREATE UNIQUE INDEX one_journal_answer ON note_blocks(note_id, practice_id) WHERE kind = 'answer';
CREATE INDEX answer_history ON note_blocks(practice_id, question_version, note_id) WHERE kind = 'answer';
CREATE TRIGGER answer_journal_parent BEFORE INSERT ON note_blocks
  WHEN NEW.kind = 'answer' AND NOT EXISTS (SELECT 1 FROM notes WHERE id = NEW.note_id AND kind = 'journal')
  BEGIN SELECT RAISE(ABORT, 'Journal parent required'); END;
CREATE TABLE journal_block_ids (id TEXT PRIMARY KEY);
CREATE TABLE daily_offers (
  day TEXT PRIMARY KEY,
  prompt_id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version > 0),
  reserved_ms INTEGER NOT NULL
);
CREATE TABLE applied_journal_commands (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  committed_ms INTEGER NOT NULL
);`;

// Capacity moments belong to the existing journal, independently of its blocks.
const V5 = `
CREATE TABLE capacity_events (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  level TEXT NOT NULL CHECK (level IN ('plenty', 'enough', 'low', 'drained')),
  recorded_ms INTEGER NOT NULL CHECK (typeof(recorded_ms) = 'integer'),
  zone TEXT NOT NULL CHECK (length(zone) BETWEEN 1 AND 100),
  offset_minutes INTEGER NOT NULL CHECK (typeof(offset_minutes) = 'integer' AND offset_minutes BETWEEN -840 AND 840),
  created_ms INTEGER NOT NULL,
  updated_ms INTEGER NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0)
);
CREATE INDEX capacity_history ON capacity_events(note_id, recorded_ms, id);
CREATE TRIGGER capacity_journal_parent BEFORE INSERT ON capacity_events
  WHEN NOT EXISTS (SELECT 1 FROM notes WHERE id = NEW.note_id AND kind = 'journal')
  BEGIN SELECT RAISE(ABORT, 'Journal parent required'); END;
CREATE TRIGGER capacity_journal_parent_update BEFORE UPDATE OF note_id ON capacity_events
  WHEN NOT EXISTS (SELECT 1 FROM notes WHERE id = NEW.note_id AND kind = 'journal')
  BEGIN SELECT RAISE(ABORT, 'Journal parent required'); END;
CREATE TRIGGER capacity_parent_kind BEFORE UPDATE OF kind ON notes
  WHEN NEW.kind <> 'journal' AND EXISTS (SELECT 1 FROM capacity_events WHERE note_id = OLD.id)
  BEGIN SELECT RAISE(ABORT, 'Journal parent required'); END;
`;

// V6 adds private labels, explicit links and Unicode search keys. Existing
// writing is preserved and indexed in bounded batches inside the migration.
const V6 = `
ALTER TABLE notes ADD COLUMN search_title TEXT;
ALTER TABLE notes ADD COLUMN search_category TEXT;
ALTER TABLE note_blocks ADD COLUMN search_text TEXT;
CREATE TABLE note_tags (
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  tag_key TEXT NOT NULL CHECK (length(tag_key) > 0),
  label TEXT NOT NULL CHECK (length(label) > 0),
  PRIMARY KEY (note_id, tag_key)
);
CREATE INDEX note_tag_lookup ON note_tags(tag_key, note_id);
CREATE TABLE note_plan_links (
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  PRIMARY KEY (note_id, plan_id)
);
CREATE INDEX plan_note_lookup ON note_plan_links(plan_id, note_id);
CREATE TABLE applied_note_commands (
  id TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL,
  note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  committed_ms INTEGER NOT NULL
);
CREATE INDEX notes_pinned ON notes(archived_ms, pinned_ms DESC, id DESC);
`;

// A saved time is a preference until the person explicitly requests delivery.
// Do not backfill this table from existing plan versions or overrides.
const V7 = `
CREATE TABLE plan_reminder_intents (
  ref TEXT PRIMARY KEY REFERENCES plan_occurrences(id) ON DELETE CASCADE,
  trigger_ms INTEGER NOT NULL CHECK (typeof(trigger_ms) = 'integer' AND trigger_ms >= 0),
  expires_ms INTEGER NOT NULL CHECK (typeof(expires_ms) = 'integer' AND expires_ms > trigger_ms),
  zone TEXT NOT NULL CHECK (length(zone) BETWEEN 1 AND 100)
);
CREATE INDEX plan_reminder_time ON plan_reminder_intents(trigger_ms);
`;

// Keep legacy absolute times and activation receipts unchanged. NULL means
// there is no relative preference, including for every pre-V8 record.
const V8 = `
ALTER TABLE plan_versions ADD COLUMN reminder_offset_minutes INTEGER
  CHECK (reminder_offset_minutes IS NULL OR
    (typeof(reminder_offset_minutes) = 'integer' AND reminder_offset_minutes BETWEEN 0 AND 524160
      AND anchor_day IS NOT NULL AND due_minute IS NOT NULL AND reminder_minute IS NULL));
ALTER TABLE plan_occurrence_overrides ADD COLUMN reminder_offset_minutes INTEGER
  CHECK (reminder_offset_minutes IS NULL OR
    (typeof(reminder_offset_minutes) = 'integer' AND reminder_offset_minutes BETWEEN 0 AND 524160
      AND day IS NOT NULL AND due_minute IS NOT NULL AND reminder_minute IS NULL));
`;

// Existing preferences do not authorize recurring delivery. Only an explicit
// post-upgrade activation can set these flags.
const V9 = `
ALTER TABLE plan_versions ADD COLUMN reminder_active INTEGER NOT NULL DEFAULT 0
  CHECK (reminder_active IN (0, 1));
ALTER TABLE plan_occurrence_overrides ADD COLUMN reminder_active INTEGER NOT NULL DEFAULT 0
  CHECK (reminder_active IN (0, 1));
ALTER TABLE plan_reminder_intents ADD COLUMN snooze_ms INTEGER
  CHECK (snooze_ms IS NULL OR
    (typeof(snooze_ms) = 'integer' AND snooze_ms > trigger_ms AND snooze_ms < expires_ms));
CREATE INDEX plan_reminder_expiry ON plan_reminder_intents(expires_ms);
CREATE TABLE applied_reminder_snoozes (
  id TEXT PRIMARY KEY,
  ref TEXT NOT NULL REFERENCES plan_occurrences(id) ON DELETE CASCADE,
  expected_revision INTEGER NOT NULL,
  snooze_ms INTEGER NOT NULL,
  committed_ms INTEGER NOT NULL
);
CREATE TABLE transition_reminders (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL CHECK (length(label) <= 100),
  minute INTEGER NOT NULL CHECK (minute BETWEEN 0 AND 1439),
  weekdays INTEGER NOT NULL CHECK (weekdays BETWEEN 1 AND 127),
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
  revision INTEGER NOT NULL CHECK (revision > 0),
  created_ms INTEGER NOT NULL,
  updated_ms INTEGER NOT NULL
);
CREATE TABLE transition_reminder_intents (
  ref TEXT PRIMARY KEY,
  schedule_id TEXT NOT NULL REFERENCES transition_reminders(id) ON DELETE CASCADE,
  source_day TEXT NOT NULL,
  trigger_ms INTEGER NOT NULL CHECK (typeof(trigger_ms) = 'integer' AND trigger_ms >= 0),
  expires_ms INTEGER NOT NULL CHECK (typeof(expires_ms) = 'integer' AND expires_ms > trigger_ms),
  zone TEXT NOT NULL CHECK (length(zone) BETWEEN 1 AND 100),
  UNIQUE (schedule_id, source_day)
);
CREATE INDEX transition_reminder_time ON transition_reminder_intents(trigger_ms);
CREATE INDEX transition_reminder_expiry ON transition_reminder_intents(expires_ms);
CREATE TABLE applied_transition_commands (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('save', 'delete')),
  fingerprint TEXT NOT NULL,
  result_id TEXT NOT NULL,
  committed_ms INTEGER NOT NULL
);
CREATE TABLE reminder_coverage (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  through_day TEXT NOT NULL,
  zone TEXT NOT NULL,
  prepared_ms INTEGER NOT NULL
);
`;

async function addRecurringReminders(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(V9);
  await db.execAsync("PRAGMA user_version = 9");
}

// A practice can be linked without being activated, so these IDs do not
// reference practice_selections. Existing plans remain unlinked.
const V10 = `
ALTER TABLE plan_versions ADD COLUMN practice_id TEXT CHECK (practice_id IS NULL OR length(practice_id) BETWEEN 1 AND 200);
ALTER TABLE plan_occurrence_overrides ADD COLUMN practice_id TEXT CHECK (practice_id IS NULL OR length(practice_id) BETWEEN 1 AND 200);
CREATE INDEX plan_version_practice ON plan_versions(practice_id) WHERE practice_id IS NOT NULL;
CREATE INDEX plan_override_practice ON plan_occurrence_overrides(practice_id) WHERE practice_id IS NOT NULL;
CREATE TABLE assessments (
  practice_id TEXT NOT NULL CHECK (length(practice_id) BETWEEN 1 AND 200),
  start_day TEXT NOT NULL,
  end_day TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('standalone', 'comparison')),
  question TEXT NOT NULL,
  answer_key TEXT NOT NULL,
  answer_label TEXT NOT NULL,
  reference_start_day TEXT,
  reference_end_day TEXT,
  revision INTEGER NOT NULL CHECK (revision > 0),
  saved_ms INTEGER NOT NULL,
  PRIMARY KEY (practice_id, end_day),
  CHECK (date(start_day, '+0 days') IS start_day AND date(end_day, '+0 days') IS end_day
    AND date(start_day, '+6 days') IS end_day),
  CHECK ((mode = 'standalone' AND answer_key IN ('manageable','mixed','hard','unsure')
      AND reference_start_day IS NULL AND reference_end_day IS NULL)
    OR (mode = 'comparison' AND answer_key IN ('easier','same','harder','too_soon')
      AND reference_start_day IS NOT NULL AND reference_end_day IS NOT NULL
      AND date(reference_start_day, '+0 days') IS reference_start_day
      AND date(reference_start_day, '+6 days') IS reference_end_day
      AND date(reference_end_day, '+1 day') IS start_day))
);
CREATE INDEX assessment_history ON assessments(end_day DESC, practice_id);
CREATE TABLE assessment_revisions (
  practice_id TEXT NOT NULL,
  end_day TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  PRIMARY KEY (practice_id, end_day)
);
CREATE TABLE applied_assessment_commands (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('save', 'delete')),
  fingerprint TEXT NOT NULL,
  committed_ms INTEGER NOT NULL
);
`;

async function addWeekReview(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(V10);
  await db.execAsync("PRAGMA user_version = 10");
}

// Review flags are local to the installation. Logical choices and deliberate
// snoozes survive restore without creating delivery jobs.
const V11 = `
ALTER TABLE plan_versions ADD COLUMN reminder_review_required INTEGER NOT NULL DEFAULT 0 CHECK (reminder_review_required IN (0, 1));
ALTER TABLE plan_occurrence_overrides ADD COLUMN reminder_review_required INTEGER NOT NULL DEFAULT 0 CHECK (reminder_review_required IN (0, 1));
ALTER TABLE transition_reminders ADD COLUMN reminder_review_required INTEGER NOT NULL DEFAULT 0 CHECK (reminder_review_required IN (0, 1));
CREATE TABLE plan_reminder_choices (
  ref TEXT PRIMARY KEY REFERENCES plan_occurrences(id) ON DELETE CASCADE,
  snooze_ms INTEGER CHECK (snooze_ms IS NULL OR (typeof(snooze_ms) = 'integer' AND snooze_ms >= 0)),
  review_required INTEGER NOT NULL CHECK (review_required IN (0, 1))
);
-- V7 and V8 explicit one-time intents predate the V9 activation flag.
-- Preserve their choice without creating any new delivery intents.
UPDATE plan_versions SET reminder_active = 1
WHERE active = 1 AND weekdays = 0 AND (reminder_minute IS NOT NULL OR reminder_offset_minutes IS NOT NULL)
  AND EXISTS (
    SELECT 1 FROM plan_reminder_intents r JOIN plan_occurrences o ON o.id = r.ref
    LEFT JOIN plan_occurrence_overrides x ON x.occurrence_id = o.id
    WHERE o.version_id = plan_versions.id AND x.occurrence_id IS NULL
      AND o.outcome IS NULL AND o.due_day IS NOT NULL
  );
UPDATE plan_occurrence_overrides SET reminder_active = 1
WHERE weekdays = 0 AND (reminder_minute IS NOT NULL OR reminder_offset_minutes IS NOT NULL)
  AND EXISTS (
    SELECT 1 FROM plan_reminder_intents r JOIN plan_occurrences o ON o.id = r.ref
    WHERE o.id = plan_occurrence_overrides.occurrence_id
      AND o.outcome IS NULL AND o.due_day IS NOT NULL
  );
INSERT INTO plan_reminder_choices (ref, snooze_ms, review_required)
  SELECT r.ref, r.snooze_ms, 0 FROM plan_reminder_intents r
  JOIN plan_occurrences o ON o.id = r.ref
  JOIN plan_versions v ON v.id = o.version_id
  LEFT JOIN plan_occurrence_overrides x ON x.occurrence_id = o.id
  WHERE r.snooze_ms IS NOT NULL OR
    (CASE WHEN x.occurrence_id IS NULL THEN v.weekdays ELSE x.weekdays END) = 0;
CREATE TABLE legacy_context (
  id TEXT PRIMARY KEY,
  source_format TEXT NOT NULL CHECK (source_format IN ('mend-legacy')),
  kind TEXT NOT NULL CHECK (kind IN ('area_reference', 'capacity_label', 'stress_flag', 'custom_text')),
  original_label TEXT NOT NULL,
  original_day TEXT,
  original_ms INTEGER
);
`;

// Daily check-ins are disabled until explicitly enabled. Delivery intents are
// disposable and never exported. An imported preference requires review.
const V12 = `
CREATE TABLE daily_check_in (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  slot_id TEXT NOT NULL UNIQUE,
  minute INTEGER NOT NULL CHECK (typeof(minute) = 'integer' AND minute BETWEEN 0 AND 1439),
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
  review_required INTEGER NOT NULL CHECK (review_required IN (0, 1)),
  revision INTEGER NOT NULL CHECK (revision > 0),
  through_day TEXT,
  coverage_zone TEXT,
  CHECK ((through_day IS NULL) = (coverage_zone IS NULL))
);
CREATE TABLE daily_check_in_intents (
  ref TEXT PRIMARY KEY,
  day TEXT NOT NULL UNIQUE,
  trigger_ms INTEGER NOT NULL CHECK (typeof(trigger_ms) = 'integer' AND trigger_ms >= 0),
  expires_ms INTEGER NOT NULL CHECK (typeof(expires_ms) = 'integer' AND expires_ms > trigger_ms),
  zone TEXT NOT NULL CHECK (length(zone) BETWEEN 1 AND 100),
  revision INTEGER NOT NULL CHECK (revision > 0)
);
CREATE INDEX daily_check_in_time ON daily_check_in_intents(trigger_ms);
`;

async function addDailyCheckIn(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(V12);
  await db.execAsync("PRAGMA user_version = 12");
}

async function addPortableRecovery(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(V11);
  await db.execAsync("PRAGMA user_version = 11");
}

async function addReminderIntents(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(V7);
  await db.execAsync("PRAGMA user_version = 7");
}

async function addReminderOffsets(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(V8);
  await db.execAsync("PRAGMA user_version = 8");
}

async function backfillNoteSearch(db: SQLiteDatabase): Promise<void> {
  let last = "";
  for (;;) {
    const rows = await db.getAllAsync<{
      id: string;
      title: string | null;
      category: string | null;
    }>(
      "SELECT id, title, category FROM notes WHERE id > ? ORDER BY id LIMIT 100",
      last,
    );
    if (!rows.length) break;
    for (const row of rows) {
      await db.runAsync(
        "UPDATE notes SET search_title = ?, search_category = ? WHERE id = ?",
        row.title === null ? null : noteSearchKey(row.title),
        row.category === null ? null : noteSearchKey(row.category),
        row.id,
      );
    }
    last = rows[rows.length - 1].id;
  }
  last = "";
  for (;;) {
    const rows = await db.getAllAsync<{ id: string; body: string }>(
      `SELECT id, body FROM note_blocks WHERE id > ?
       AND kind IN ('text', 'prompt', 'marker') ORDER BY id LIMIT 100`,
      last,
    );
    if (!rows.length) break;
    for (const row of rows) {
      await db.runAsync(
        "UPDATE note_blocks SET search_text = ? WHERE id = ?",
        noteSearchKey(row.body),
        row.id,
      );
    }
    last = rows[rows.length - 1].id;
  }
}

export async function migrateDatabase(
  db: SQLiteDatabase,
  initialize: boolean,
): Promise<void> {
  const version = (
    await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version")
  )?.user_version;
  if (version === 12) return;
  if (version === 11) {
    await db.withTransactionAsync(async () => {
      await db.getFirstAsync("SELECT count(*) FROM transition_reminders");
      await addDailyCheckIn(db);
      const integrity = await db.getFirstAsync<{ integrity_check: string }>(
        "PRAGMA integrity_check",
      );
      const foreign = await db.getAllAsync("PRAGMA foreign_key_check");
      if (integrity?.integrity_check !== "ok" || foreign.length)
        throw new Error("Storage integrity check failed");
    });
    return;
  }
  if (version === 10) {
    await db.withTransactionAsync(async () => {
      await db.getFirstAsync("SELECT count(*) FROM assessments");
      await addPortableRecovery(db);
      await addDailyCheckIn(db);
      const integrity = await db.getFirstAsync<{ integrity_check: string }>(
        "PRAGMA integrity_check",
      );
      const foreign = await db.getAllAsync("PRAGMA foreign_key_check");
      if (integrity?.integrity_check !== "ok" || foreign.length)
        throw new Error("Storage integrity check failed");
    });
    return;
  }
  if (version === 6 || version === 7 || version === 8 || version === 9) {
    await db.withTransactionAsync(async () => {
      await db.getFirstAsync("SELECT count(*) FROM plan_occurrences");
      await db.getFirstAsync("SELECT count(*) FROM plan_versions");
      await db.getFirstAsync("SELECT count(*) FROM plan_occurrence_overrides");
      if (version === 6) await addReminderIntents(db);
      else await db.getFirstAsync("SELECT count(*) FROM plan_reminder_intents");
      if (version < 8) await addReminderOffsets(db);
      if (version < 9) await addRecurringReminders(db);
      else {
        await db.getFirstAsync("SELECT count(*) FROM transition_reminders");
        await db.getFirstAsync("SELECT count(*) FROM reminder_coverage");
      }
      await addWeekReview(db);
      await addPortableRecovery(db);
      await addDailyCheckIn(db);
      const integrity = await db.getFirstAsync<{ integrity_check: string }>(
        "PRAGMA integrity_check",
      );
      const foreignKeys = await db.getAllAsync("PRAGMA foreign_key_check");
      if (integrity?.integrity_check !== "ok" || foreignKeys.length)
        throw new Error("Storage integrity check failed");
    });
    return;
  }
  if (
    version !== 5 &&
    version !== 4 &&
    version !== 3 &&
    version !== 2 &&
    version !== 1 &&
    !(version === 0 && initialize)
  ) {
    throw new Error("Storage recovery required");
  }
  await db.withTransactionAsync(async () => {
    if (version === 0) {
      await db.execAsync(V1);
      await db.execAsync("PRAGMA user_version = 1");
    }
    // Verify the existing foundation before advancing its schema version.
    await db.getFirstAsync("SELECT count(*) FROM fixture");
    if (version === 2 || version === 3 || version === 4 || version === 5) {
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
    if (version !== 2 && version !== 3 && version !== 4 && version !== 5) {
      await db.execAsync(V2);
      await db.execAsync("PRAGMA user_version = 2");
    }
    if (version !== 3 && version !== 4 && version !== 5) {
      await db.execAsync(V3);
      await db.execAsync("PRAGMA user_version = 3");
    } else {
      await db.getFirstAsync("SELECT count(*) FROM plans");
      await db.getFirstAsync("SELECT count(*) FROM plan_versions");
      await db.getFirstAsync("SELECT count(*) FROM plan_occurrences");
      await db.getFirstAsync("SELECT count(*) FROM plan_occurrence_overrides");
      await db.getFirstAsync("SELECT count(*) FROM applied_plan_commands");
    }
    if (version !== 4 && version !== 5) {
      await db.execAsync(V4);
      await db.execAsync("PRAGMA user_version = 4");
    } else {
      await db.getFirstAsync("SELECT count(*) FROM notes");
      await db.getFirstAsync("SELECT count(*) FROM note_blocks");
      await db.getFirstAsync("SELECT count(*) FROM journal_block_ids");
      await db.getFirstAsync("SELECT count(*) FROM daily_offers");
      await db.getFirstAsync("SELECT count(*) FROM applied_journal_commands");
    }
    if (version !== 5) {
      await db.execAsync(V5);
      await db.execAsync("PRAGMA user_version = 5");
    } else {
      await db.getFirstAsync("SELECT count(*) FROM capacity_events");
    }
    await db.execAsync(V6);
    await backfillNoteSearch(db);
    await db.execAsync("PRAGMA user_version = 6");
    await addReminderIntents(db);
    await addReminderOffsets(db);
    await addRecurringReminders(db);
    await addWeekReview(db);
    await addPortableRecovery(db);
    await addDailyCheckIn(db);
    const integrity = await db.getFirstAsync<{ integrity_check: string }>(
      "PRAGMA integrity_check",
    );
    const foreignKeys = await db.getAllAsync("PRAGMA foreign_key_check");
    if (integrity?.integrity_check !== "ok" || foreignKeys.length) {
      throw new Error("Storage integrity check failed");
    }
  });
}
