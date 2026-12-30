import { migrateDatabase } from "../migrations";
import { createTestDatabase } from "./sqliteTestAdapter";

function removeV11(test: ReturnType<typeof createTestDatabase>): void {
  test.native.exec(`
    DROP TABLE daily_check_in_intents;
    DROP TABLE daily_check_in;
    DROP TABLE plan_reminder_choices;
    DROP TABLE legacy_context;
    ALTER TABLE plan_versions DROP COLUMN reminder_review_required;
    ALTER TABLE plan_occurrence_overrides DROP COLUMN reminder_review_required;
    ALTER TABLE transition_reminders DROP COLUMN reminder_review_required;
  `);
}
function removeV10(test: ReturnType<typeof createTestDatabase>): void {
  removeV11(test);
  test.native.exec(`
    DROP TABLE applied_assessment_commands;
    DROP TABLE assessment_revisions;
    DROP TABLE assessments;
    DROP INDEX plan_version_practice;
    DROP INDEX plan_override_practice;
    ALTER TABLE plan_versions DROP COLUMN practice_id;
    ALTER TABLE plan_occurrence_overrides DROP COLUMN practice_id;
  `);
}

function removeV9(test: ReturnType<typeof createTestDatabase>): void {
  removeV10(test);
  test.native.exec(`
    DROP TABLE reminder_coverage;
    DROP INDEX plan_reminder_expiry;
    DROP TABLE applied_transition_commands;
    DROP TABLE transition_reminder_intents;
    DROP TABLE transition_reminders;
    DROP TABLE applied_reminder_snoozes;
    ALTER TABLE plan_versions DROP COLUMN reminder_active;
    ALTER TABLE plan_occurrence_overrides DROP COLUMN reminder_active;
    ALTER TABLE plan_reminder_intents DROP COLUMN snooze_ms;
  `);
}

function removeV8(test: ReturnType<typeof createTestDatabase>): void {
  removeV9(test);
  test.native.exec(`
    ALTER TABLE plan_versions DROP COLUMN reminder_offset_minutes;
    ALTER TABLE plan_occurrence_overrides DROP COLUMN reminder_offset_minutes;
  `);
}

// Recreate the actual pre-V6 shape when exercising older migrations.
function removeV6(test: ReturnType<typeof createTestDatabase>): void {
  removeV8(test);
  test.native.exec(`
    DROP TABLE plan_reminder_intents;
    DROP TABLE applied_note_commands;
    DROP TABLE note_plan_links;
    DROP TABLE note_tags;
    DROP INDEX notes_pinned;
    ALTER TABLE notes DROP COLUMN search_title;
    ALTER TABLE notes DROP COLUMN search_category;
    ALTER TABLE note_blocks DROP COLUMN search_text;
  `);
}

it("upgrades v1 without losing the protected fixture", async () => {
  const test = createTestDatabase();
  try {
    test.native.exec(`
      CREATE TABLE fixture (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL);
      INSERT INTO fixture VALUES (1, 'Fictional journal entry');
      PRAGMA user_version = 1;
    `);
    await migrateDatabase(test.db, false);
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 12,
    });
    expect(test.native.prepare("SELECT body FROM fixture").get()).toMatchObject(
      {
        body: "Fictional journal entry",
      },
    );
    await migrateDatabase(test.db, false);
    expect(
      test.native.prepare("SELECT count(*) AS n FROM preferences").get(),
    ).toMatchObject({ n: 1 });
  } finally {
    test.close();
  }
});

it("rolls back schema and version on failure and rejects unknown versions", async () => {
  const test = createTestDatabase();
  try {
    test.native.exec(`
      CREATE TABLE fixture (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL);
      INSERT INTO fixture VALUES (1, 'Fictional journal entry');
      PRAGMA user_version = 1;
    `);
    test.failAfter("PRAGMA user_version = 2");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Injected failure",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 1,
    });
    expect(test.native.prepare("SELECT body FROM fixture").get()).toMatchObject(
      { body: "Fictional journal entry" },
    );
    expect(
      test.native
        .prepare("SELECT name FROM sqlite_master WHERE name = 'preferences'")
        .get(),
    ).toBeUndefined();
    test.native.exec("PRAGMA user_version = 13");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Storage recovery required",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 13,
    });
  } finally {
    test.close();
  }
});

it("creates fresh stores only when explicitly initializing", async () => {
  const test = createTestDatabase();
  try {
    await expect(migrateDatabase(test.db, false)).rejects.toThrow();
    await migrateDatabase(test.db, true);
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 12,
    });
    expect(test.native.prepare("SELECT * FROM fixture").all()).toHaveLength(0);
  } finally {
    test.close();
  }
});

it("preserves an invalid v1 store without advancing its version", async () => {
  const test = createTestDatabase();
  try {
    test.native.exec("PRAGMA user_version = 1");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow();
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 1,
    });
    expect(
      test.native
        .prepare("SELECT name FROM sqlite_master WHERE name = 'preferences'")
        .get(),
    ).toBeUndefined();
  } finally {
    test.close();
  }
});

it("D03 upgrades v2 atomically and preserves M1 records across an interrupted v3 migration", async () => {
  const test = createTestDatabase();
  try {
    await migrateDatabase(test.db, true);
    removeV6(test);
    test.native.exec(`
      DROP TABLE capacity_events;
      DROP TABLE applied_journal_commands;
      DROP TABLE daily_offers;
      DROP TABLE journal_block_ids;
      DROP TABLE note_blocks;
      DROP TABLE notes;
      DROP TABLE applied_plan_commands;
      DROP TABLE plan_occurrence_overrides;
      DROP TABLE plan_occurrences;
      DROP TABLE plan_versions;
      DROP TABLE plans;
      INSERT INTO fixture VALUES (1, 'Synthetic fixture');
      UPDATE preferences SET setup_complete = 1 WHERE id = 1;
      INSERT INTO discovery_preferences VALUES ('trust');
      INSERT INTO day_choices VALUES ('2026-12-21', 'home', 1);
      PRAGMA user_version = 2;
    `);
    test.failAfter("PRAGMA user_version = 3");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Injected failure",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 2,
    });
    expect(
      test.native
        .prepare("SELECT name FROM sqlite_master WHERE name = 'plans'")
        .get(),
    ).toBeUndefined();
    expect(test.native.prepare("SELECT body FROM fixture").get()).toMatchObject(
      { body: "Synthetic fixture" },
    );
    test.failAfter();
    await migrateDatabase(test.db, false);
    await migrateDatabase(test.db, false);
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 12,
    });
    expect(
      test.native.prepare("SELECT setup_complete FROM preferences").get(),
    ).toMatchObject({ setup_complete: 1 });
    expect(
      test.native.prepare("SELECT key FROM discovery_preferences").get(),
    ).toMatchObject({ key: "trust" });
    expect(
      test.native.prepare("SELECT rest FROM day_choices").get(),
    ).toMatchObject({ rest: 1 });
    expect(
      test.native.prepare("SELECT count(*) AS n FROM plans").get(),
    ).toMatchObject({ n: 0 });
  } finally {
    test.close();
  }
});

it("D03 fails closed when the v2 baseline is incomplete", async () => {
  const test = createTestDatabase();
  try {
    test.native.exec(`
      CREATE TABLE fixture (id INTEGER PRIMARY KEY, body TEXT NOT NULL);
      CREATE TABLE preferences (id INTEGER PRIMARY KEY, setup_complete INTEGER);
      PRAGMA user_version = 2;
    `);
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Storage recovery required",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 2,
    });
    expect(
      test.native
        .prepare("SELECT name FROM sqlite_master WHERE name = 'plans'")
        .get(),
    ).toBeUndefined();
  } finally {
    test.close();
  }
});

it("D03 / D10 upgrades v3 atomically without changing M1 or plan history", async () => {
  const test = createTestDatabase();
  try {
    await migrateDatabase(test.db, true);
    removeV6(test);
    test.native.exec(`
      DROP TABLE capacity_events;
      DROP TABLE applied_journal_commands;
      DROP TABLE daily_offers;
      DROP TABLE journal_block_ids;
      DROP TABLE note_blocks;
      DROP TABLE notes;
      INSERT INTO fixture VALUES (1, 'Synthetic protected writing');
      UPDATE preferences SET setup_complete = 1 WHERE id = 1;
      INSERT INTO discovery_preferences VALUES ('trust');
      INSERT INTO practice_selections (id, sort_order, cue) VALUES ('listen.01', 0, 'Private cue');
      INSERT INTO practice_periods
        (id, practice_id, slot, start_day, start_ms, start_zone, start_offset)
        VALUES ('period', 'listen.01', 0, '2026-12-21', 1000, 'UTC', 0);
      INSERT INTO day_choices VALUES ('2026-12-21', 'home', 1);
      INSERT INTO pauses VALUES ('contact', 1000, NULL);
      INSERT INTO plans VALUES ('plan', 0, 1000, 1001, 2);
      INSERT INTO plan_versions
        (id, plan_id, source_start, active, anchor_day, title, due_minute, weekdays, promise)
        VALUES ('version', 'plan', '2026-12-21', 1, '2026-12-21', 'Synthetic promise', 600, 1, 1);
      INSERT INTO plan_occurrences
        (id, plan_id, version_id, source_day, source_key, due_day, due_minute, outcome, outcome_ms)
        VALUES ('occurrence', 'plan', 'version', '2026-12-21', '2026-12-21',
          '2026-12-21', 600, 'changed', 1001);
      INSERT INTO applied_plan_commands VALUES ('receipt', 'outcome', 'signature', 'occurrence', 1001);
      PRAGMA user_version = 3;
    `);
    const snapshot = () =>
      [
        "fixture",
        "preferences",
        "discovery_preferences",
        "practice_selections",
        "practice_periods",
        "day_choices",
        "pauses",
        "plans",
        "plan_versions",
        "plan_occurrences",
        "applied_plan_commands",
      ].map((table) =>
        test.native
          .prepare(`SELECT * FROM ${table}`)
          .all()
          .map((row) =>
            Object.fromEntries(
              Object.entries(row).filter(
                ([key]) =>
                  ![
                    "search_title",
                    "search_category",
                    "search_text",
                    "reminder_offset_minutes",
                    "reminder_active",
                    "reminder_review_required",
                  ].includes(key) &&
                  !(table === "plan_versions" && key === "practice_id"),
              ),
            ),
          ),
      );
    const original = snapshot();
    test.failAfter("PRAGMA user_version = 4");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Injected failure",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 3,
    });
    expect(
      test.native
        .prepare("SELECT name FROM sqlite_master WHERE name = 'notes'")
        .get(),
    ).toBeUndefined();
    expect(snapshot()).toEqual(original);
    test.failAfter();
    await migrateDatabase(test.db, false);
    await migrateDatabase(test.db, false);
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 12,
    });
    expect(snapshot()).toEqual(original);
    expect(
      test.native.prepare("SELECT count(*) AS n FROM notes").get(),
    ).toMatchObject({ n: 0 });
    expect(test.native.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  } finally {
    test.close();
  }
});

it("D03 rejects an incomplete v3 store without creating journal tables", async () => {
  const test = createTestDatabase();
  try {
    await migrateDatabase(test.db, true);
    removeV6(test);
    test.native.exec(`
      DROP TABLE capacity_events;
      DROP TABLE applied_journal_commands; DROP TABLE daily_offers;
      DROP TABLE journal_block_ids; DROP TABLE note_blocks; DROP TABLE notes;
      DROP TABLE plan_occurrence_overrides; PRAGMA user_version = 3;
    `);
    await expect(migrateDatabase(test.db, false)).rejects.toThrow();
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 3,
    });
    expect(
      test.native
        .prepare("SELECT name FROM sqlite_master WHERE name = 'notes'")
        .get(),
    ).toBeUndefined();
  } finally {
    test.close();
  }
});

it("D12 upgrades v4 atomically without changing journal, plan or M1 records", async () => {
  const test = createTestDatabase();
  try {
    await migrateDatabase(test.db, true);
    removeV6(test);
    test.native.exec(`
      DROP TABLE capacity_events;
      DROP TRIGGER capacity_parent_kind;
      INSERT INTO fixture VALUES (1, 'Synthetic fixture');
      UPDATE preferences SET setup_complete = 1 WHERE id = 1;
      INSERT INTO practice_selections (id, sort_order, cue) VALUES ('listen.01', 0, 'Private cue');
      INSERT INTO practice_periods
        (id, practice_id, slot, start_day, start_ms, start_zone, start_offset)
        VALUES ('period', 'listen.01', 0, '2026-12-21', 1000, 'UTC', 0);
      INSERT INTO plans VALUES ('plan', 0, 1000, 1001, 2);
      INSERT INTO plan_versions
        (id, plan_id, source_start, active, anchor_day, title, due_minute, weekdays, promise)
        VALUES ('version', 'plan', '2026-12-21', 1, '2026-12-21', 'Synthetic promise', 600, 1, 1);
      INSERT INTO plan_occurrences
        (id, plan_id, version_id, source_day, source_key, due_day, due_minute, outcome, outcome_ms)
        VALUES ('occurrence', 'plan', 'version', '2026-12-21', '2026-12-21',
          '2026-12-21', 600, 'changed', 1001);
      INSERT INTO applied_plan_commands VALUES ('plan-receipt', 'outcome', 'signature', 'occurrence', 1001);
      INSERT INTO notes (id, kind, day, zone, creation_order, created_ms, updated_ms, revision)
        VALUES ('journal', 'journal', '2026-12-21', 'UTC', 0, 1000, 1001, 3);
      INSERT INTO note_blocks
        (id, note_id, position, kind, body, created_ms, updated_ms, revision)
        VALUES ('text', 'journal', 0, 'text', 'Synthetic prose', 1000, 1001, 2);
      INSERT INTO note_blocks
        (id, note_id, position, kind, practice_id, practice_label, question_version,
         question, answer_key, answer_label, answered_ms, created_ms, updated_ms, revision)
        VALUES ('answer', 'journal', 1, 'answer', 'listen.01', 'Listen', 1,
          'Synthetic question', 'yes', 'Yes', 1001, 1001, 1001, 1);
      INSERT INTO journal_block_ids VALUES ('text'), ('answer');
      INSERT INTO applied_journal_commands VALUES ('journal-receipt', '2026-12-21', 'signature', 1001);
      PRAGMA user_version = 4;
    `);
    const snapshot = () =>
      [
        "fixture",
        "preferences",
        "practice_selections",
        "practice_periods",
        "plans",
        "plan_versions",
        "plan_occurrences",
        "applied_plan_commands",
        "notes",
        "note_blocks",
        "journal_block_ids",
        "applied_journal_commands",
      ].map((table) =>
        test.native
          .prepare(`SELECT * FROM ${table}`)
          .all()
          .map((row) =>
            Object.fromEntries(
              Object.entries(row).filter(
                ([key]) =>
                  ![
                    "search_title",
                    "search_category",
                    "search_text",
                    "reminder_offset_minutes",
                    "reminder_active",
                    "reminder_review_required",
                  ].includes(key) &&
                  !(table === "plan_versions" && key === "practice_id"),
              ),
            ),
          ),
      );
    const original = snapshot();
    test.failAfter("PRAGMA user_version = 5");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Injected failure",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 4,
    });
    expect(
      test.native
        .prepare(
          "SELECT name FROM sqlite_master WHERE name = 'capacity_events'",
        )
        .get(),
    ).toBeUndefined();
    expect(snapshot()).toEqual(original);
    test.failAfter();
    await migrateDatabase(test.db, false);
    await migrateDatabase(test.db, false);
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 12,
    });
    expect(snapshot()).toEqual(original);
    expect(test.native.prepare("SELECT * FROM capacity_events").all()).toEqual(
      [],
    );
    expect(test.native.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  } finally {
    test.close();
  }
});

it("D03 / D14 upgrades v5 atomically and backfills only writing search keys", async () => {
  const test = createTestDatabase();
  try {
    await migrateDatabase(test.db, true);
    removeV6(test);
    test.native.exec(`
      INSERT INTO notes (id,kind,day,zone,creation_order,created_ms,updated_ms,revision)
        VALUES ('journal','journal','2026-12-20','UTC',0,100,101,2);
      INSERT INTO note_blocks
        (id,note_id,position,kind,body,created_ms,updated_ms,revision)
        VALUES ('writing','journal',0,'text','CAFÉ private writing',100,101,1);
      INSERT INTO note_blocks
        (id,note_id,position,kind,practice_id,practice_label,question_version,question,
         answer_key,answer_label,answered_ms,created_ms,updated_ms,revision)
        VALUES ('answer','journal',1,'answer','p','Private practice',1,'Private question',
          'yes','Private answer',101,101,101,1);
      PRAGMA user_version = 5;
    `);
    const original = test.native
      .prepare("SELECT * FROM note_blocks ORDER BY id")
      .all();
    test.failAfter("PRAGMA user_version = 6");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Injected failure",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 5,
    });
    expect(
      test.native.prepare("SELECT * FROM note_blocks ORDER BY id").all(),
    ).toEqual(original);
    expect(
      test.native
        .prepare("SELECT name FROM sqlite_master WHERE name = 'note_tags'")
        .get(),
    ).toBeUndefined();
    test.failAfter();
    await migrateDatabase(test.db, false);
    expect(
      test.native
        .prepare("SELECT search_text FROM note_blocks WHERE id = 'writing'")
        .get(),
    ).toMatchObject({ search_text: "café private writing" });
    expect(
      test.native
        .prepare("SELECT search_text FROM note_blocks WHERE id = 'answer'")
        .get(),
    ).toMatchObject({ search_text: null });
    expect(test.native.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  } finally {
    test.close();
  }
});

it("F11: upgrades V6 without activating existing reminder preferences and rolls back an interrupted migration", async () => {
  const test = createTestDatabase();
  try {
    await migrateDatabase(test.db, true);
    removeV8(test);
    test.native.exec(`
      DROP TABLE plan_reminder_intents;
      INSERT INTO plans VALUES ('plan', 1, 100, 100, 1);
      INSERT INTO plan_versions
        (id, plan_id, source_start, active, anchor_day, title, weekdays, promise, reminder_minute)
        VALUES ('version', 'plan', '2027-01-01', 1, '2027-01-01', 'Fictional plan', 0, 0, 600);
      INSERT INTO plan_occurrences
        (id, plan_id, version_id, source_day, source_key, due_day)
        VALUES ('ref', 'plan', 'version', '2027-01-01', '2027-01-01', '2027-01-01');
      PRAGMA user_version = 6;
    `);
    test.failAfter("PRAGMA user_version = 7");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Injected failure",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 6,
    });
    expect(
      test.native
        .prepare(
          "SELECT name FROM sqlite_master WHERE name = 'plan_reminder_intents'",
        )
        .get(),
    ).toBeUndefined();
    test.failAfter();
    await migrateDatabase(test.db, false);
    expect(
      test.native.prepare("SELECT reminder_minute FROM plan_versions").get(),
    ).toMatchObject({ reminder_minute: 600 });
    expect(
      test.native
        .prepare("SELECT count(*) AS n FROM plan_reminder_intents")
        .get(),
    ).toMatchObject({ n: 0 });
  } finally {
    test.close();
  }
});

it("F11: V7 preserves legacy preferences and existing activation receipts when upgrading to V8", async () => {
  const test = createTestDatabase();
  try {
    await migrateDatabase(test.db, true);
    removeV8(test);
    test.native.exec(`
      INSERT INTO plans VALUES ('plan', 1, 100, 100, 1);
      INSERT INTO plan_versions
        (id, plan_id, source_start, active, anchor_day, title, due_minute, weekdays,
         promise, reminder_minute, fixed_ms, zone)
        VALUES ('version', 'plan', '2027-01-01', 1, '2027-01-01', 'Fictional plan',
          720, 0, 0, 600, 1800000000000, 'UTC');
      INSERT INTO plan_occurrences
        (id, plan_id, version_id, source_day, source_key, due_day, due_minute)
        VALUES ('ref', 'plan', 'version', '2027-01-01', '2027-01-01', '2027-01-01', 720);
      INSERT INTO plan_occurrence_overrides
        (occurrence_id, day, title, due_minute, weekdays, promise, reminder_minute, fixed_ms, zone)
        VALUES ('ref', '2027-01-01', 'Fictional override', 720, 0, 0, 610, 1800000000000, 'UTC');
      INSERT INTO plan_reminder_intents VALUES ('ref', 1799990000000, 1799993600000, 'UTC');
      INSERT INTO applied_plan_commands VALUES ('receipt', 'create', 'signature', 'ref', 100);
      PRAGMA user_version = 7;
    `);
    const snapshot = () =>
      [
        "plan_versions",
        "plan_occurrence_overrides",
        "plan_reminder_intents",
        "applied_plan_commands",
      ].map((table) => test.native.prepare(`SELECT * FROM ${table}`).all());
    const before = snapshot();
    test.failAfter("PRAGMA user_version = 8");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Injected failure",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 7,
    });
    expect(snapshot()).toEqual(before);
    test.failAfter();
    await migrateDatabase(test.db, false);
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 12,
    });
    const after = snapshot();
    expect(after[0]).toEqual([
      expect.objectContaining({
        reminder_minute: 600,
        reminder_offset_minutes: null,
      }),
    ]);
    expect(after[1]).toEqual([
      expect.objectContaining({
        reminder_minute: 610,
        reminder_offset_minutes: null,
        reminder_active: 1,
      }),
    ]);
    expect(after[2]).toEqual(
      before[2].map((row) => ({ ...row, snooze_ms: null })),
    );
    expect(after[3]).toEqual(before[3]);
    expect(() =>
      test.native.exec("UPDATE plan_versions SET reminder_offset_minutes = 0"),
    ).toThrow();
    expect(test.native.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  } finally {
    test.close();
  }
});

it("F11: V8 preserves one-off activation and does not activate old recurring preferences", async () => {
  const test = createTestDatabase();
  try {
    await migrateDatabase(test.db, true);
    removeV9(test);
    test.native.exec(`
      INSERT INTO plans VALUES ('one', 1, 100, 100, 1), ('repeat', 2, 100, 100, 1);
      INSERT INTO plan_versions
        (id, plan_id, source_start, active, anchor_day, title, due_minute, weekdays, promise, reminder_offset_minutes)
        VALUES ('v1', 'one', '2027-01-01', 1, '2027-01-01', 'Synthetic one', 720, 0, 0, 60),
          ('v2', 'repeat', '2027-01-01', 1, '2027-01-01', 'Synthetic repeat', 720, 2, 0, 60);
      INSERT INTO plan_occurrences (id, plan_id, version_id, source_day, source_key, due_day, due_minute)
        VALUES ('r1', 'one', 'v1', '2027-01-01', '2027-01-01', '2027-01-01', 720);
      INSERT INTO plan_reminder_intents VALUES ('r1', 1799990000000, 1799993600000, 'UTC');
      PRAGMA user_version = 8;
    `);
    test.failAfter("PRAGMA user_version = 9");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Injected failure",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 8,
    });
    expect(
      test.native
        .prepare(
          "SELECT name FROM sqlite_master WHERE name = 'transition_reminders'",
        )
        .get(),
    ).toBeUndefined();
    test.failAfter();
    await migrateDatabase(test.db, false);
    expect(
      test.native
        .prepare("SELECT reminder_active FROM plan_versions ORDER BY id")
        .all(),
    ).toEqual([{ reminder_active: 1 }, { reminder_active: 0 }]);
    expect(
      test.native
        .prepare("SELECT ref, trigger_ms, snooze_ms FROM plan_reminder_intents")
        .all(),
    ).toEqual([{ ref: "r1", trigger_ms: 1799990000000, snooze_ms: null }]);
    expect(
      test.native
        .prepare("SELECT count(*) AS n FROM transition_reminders")
        .get(),
    ).toMatchObject({ n: 0 });
    expect(test.native.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  } finally {
    test.close();
  }
});

it("F10: V9 upgrades without linking old plans and rolls back interrupted review migration", async () => {
  const test = createTestDatabase();
  try {
    await migrateDatabase(test.db, true);
    removeV10(test);
    test.native.exec(`
      INSERT INTO plans VALUES ('p', 1, 1, 1, 1);
      INSERT INTO plan_versions (id, plan_id, source_start, active, anchor_day, title, weekdays, promise)
        VALUES ('v', 'p', '2026-12-21', 1, '2026-12-21', 'Synthetic', 0, 0);
      INSERT INTO plan_occurrences (id, plan_id, version_id, source_day, source_key, due_day)
        VALUES ('r', 'p', 'v', '2026-12-21', '2026-12-21', '2026-12-21');
      PRAGMA user_version = 9;
    `);
    test.failAfter("PRAGMA user_version = 10");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Injected failure",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 9,
    });
    expect(
      test.native
        .prepare("PRAGMA table_info(plan_versions)")
        .all()
        .some((row) => row.name === "practice_id"),
    ).toBe(false);
    test.failAfter();
    await migrateDatabase(test.db, false);
    expect(
      test.native.prepare("SELECT practice_id FROM plan_versions").get(),
    ).toMatchObject({ practice_id: null });
    expect(
      test.native.prepare("SELECT id, outcome FROM plan_occurrences").get(),
    ).toMatchObject({ id: "r", outcome: null });
    expect(
      test.native.prepare("SELECT count(*) AS n FROM assessments").get(),
    ).toMatchObject({ n: 0 });
  } finally {
    test.close();
  }
});

it("upgrades V10 atomically and preserves only explicit reminder choices", async () => {
  const test = createTestDatabase();
  try {
    await migrateDatabase(test.db, true);
    removeV11(test);
    test.native.exec(`
      PRAGMA user_version = 10;
      INSERT INTO plans VALUES ('p', 0, 0, 0, 1);
      INSERT INTO plan_versions
        (id,plan_id,source_start,active,anchor_day,title,due_minute,weekdays,promise,reminder_minute,reminder_active)
        VALUES ('once','p','2026-12-21',1,'2026-12-21','Synthetic',600,0,0,540,0),
               ('series','p','2026-12-22',1,'2026-12-22','Synthetic',600,1,0,540,1);
      INSERT INTO plan_occurrences (id,plan_id,version_id,source_day,source_key,due_day)
        VALUES ('a','p','once','2026-12-21','2026-12-21','2026-12-21'),
               ('b','p','series','2026-12-22','2026-12-22','2026-12-22'),
               ('c','p','series','2026-12-29','2026-12-29','2026-12-29');
      INSERT INTO plan_reminder_intents (ref,trigger_ms,expires_ms,zone,snooze_ms)
        VALUES ('a',100,1000,'UTC',NULL),('b',100,1000,'UTC',NULL),('c',100,1000,'UTC',200);
    `);
    test.failAfter("PRAGMA user_version = 11");
    await expect(migrateDatabase(test.db, false)).rejects.toThrow(
      "Injected failure",
    );
    expect(test.native.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: 10,
    });
    expect(
      test.native
        .prepare(
          "SELECT name FROM sqlite_master WHERE name = 'plan_reminder_choices'",
        )
        .get(),
    ).toBeUndefined();
    test.failAfter();
    await migrateDatabase(test.db, false);
    expect(
      test.native
        .prepare(
          "SELECT ref,snooze_ms,review_required FROM plan_reminder_choices ORDER BY ref",
        )
        .all(),
    ).toEqual([
      { ref: "a", snooze_ms: null, review_required: 0 },
      { ref: "c", snooze_ms: 200, review_required: 0 },
    ]);
    expect(
      test.native.prepare("SELECT count(*) n FROM plan_reminder_intents").get(),
    ).toMatchObject({ n: 3 });
    expect(
      test.native
        .prepare("SELECT reminder_active FROM plan_versions WHERE id = 'once'")
        .get(),
    ).toMatchObject({ reminder_active: 1 });
  } finally {
    test.close();
  }
});
