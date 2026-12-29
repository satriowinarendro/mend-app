import { noteSearchKey, noteTagKey } from "../../features/notes/search";
import { migrateDatabase } from "../migrations";
import {
  decodePortableBackup,
  encodePortableBackup,
  readDestinationSafety,
  readPortableSnapshot,
  stagePortableBackup,
} from "../portableBackup";
import { createTestDatabase } from "./sqliteTestAdapter";

const plan = "12345678-1234-4234-8234-123456789abc";
const day = "2026-12-21";
const ms = Date.parse(day + "T00:00:00.000Z");
async function seed(test: ReturnType<typeof createTestDatabase>) {
  await migrateDatabase(test.db, true);
  test.native.exec(`
    UPDATE preferences SET setup_complete = 1;
    INSERT INTO discovery_preferences VALUES ('trust');
    INSERT INTO practice_selections (id, sort_order, reason) VALUES ('decisions.01', 0, 'Synthetic reason');
    INSERT INTO practice_periods VALUES ('period', 'decisions.01', 0, '${day}', ${ms}, 'UTC', 0, NULL, NULL, NULL, NULL);
    INSERT INTO day_choices VALUES ('${day}', 'home', 1);
    INSERT INTO pauses VALUES ('contact', ${ms}, NULL);
    INSERT INTO daily_offers VALUES ('${day}', 'prompt', 1, ${ms});
    INSERT INTO plans VALUES ('${plan}', 0, ${ms}, ${ms}, 1);
    INSERT INTO plan_versions (id,plan_id,source_start,active,anchor_day,title,due_minute,weekdays,promise,reminder_minute,reminder_active)
      VALUES ('version', '${plan}', '${day}', 1, '${day}', 'Synthetic plan', 600, 0, 0, 540, 1);
    INSERT INTO plan_occurrences (id,plan_id,version_id,source_day,source_key,due_day,due_minute)
      VALUES ('${plan}~${day}', '${plan}', 'version', '${day}', '${day}', '${day}', 600);
    INSERT INTO plan_reminder_choices VALUES ('${plan}~${day}', NULL, 0);
    INSERT INTO notes (id,kind,day,zone,creation_order,created_ms,updated_ms,revision)
      VALUES ('note','journal','${day}','UTC',0,${ms},${ms},1);
    INSERT INTO note_blocks (id,note_id,position,kind,body,created_ms,updated_ms,revision)
      VALUES ('block','note',0,'text','Synthetic writing',${ms},${ms},1);
    INSERT INTO note_plan_links VALUES ('note','${plan}');
    INSERT INTO capacity_events VALUES ('event','note','low',${ms},'UTC',0,${ms},${ms},1);
    INSERT INTO assessments VALUES ('decisions.01','2026-12-15','${day}','standalone','Synthetic question','mixed','Mixed',NULL,NULL,1,${ms});
    INSERT INTO legacy_context VALUES ('legacy','mend-legacy','stress_flag','Original label',NULL,NULL);
  `);
  test.native.prepare("INSERT INTO journal_block_ids VALUES (?)").run("block");
  test.native
    .prepare("INSERT INTO note_tags VALUES (?, ?, ?)")
    .run("note", noteTagKey("Example"), "Example");
}

it("D05 / D06 round trips typed records, gates reminders and preserves destination safety", async () => {
  const source = createTestDatabase(),
    target = createTestDatabase(),
    destination = createTestDatabase();
  try {
    await seed(source);
    await migrateDatabase(target.db, true);
    await migrateDatabase(destination.db, true);
    destination.native.exec(`
      INSERT INTO pauses VALUES ('full', ${ms}, NULL);
      INSERT INTO day_choices VALUES ('${day}', NULL, 1);
    `);
    const snapshot = await readPortableSnapshot(source.db);
    const wire = encodePortableBackup(snapshot);
    const decoded = decodePortableBackup(wire);
    const safety = await readDestinationSafety(destination.db, ms + 1000);
    await stagePortableBackup(target.db, decoded, safety);
    const restored = await readPortableSnapshot(target.db);
    expect(restored.records.notes).toEqual(snapshot.records.notes);
    expect(restored.records.note_blocks).toEqual(snapshot.records.note_blocks);
    expect(restored.records.assessments).toEqual(snapshot.records.assessments);
    expect(restored.records.legacy_context).toEqual(
      snapshot.records.legacy_context,
    );
    expect(restored.records.pauses.map((p) => p.scope).sort()).toEqual([
      "contact",
      "full",
    ]);
    expect(
      target.native
        .prepare("SELECT reminder_review_required FROM plan_versions")
        .get(),
    ).toMatchObject({ reminder_review_required: 1 });
    expect(
      target.native
        .prepare("SELECT review_required FROM plan_reminder_choices")
        .get(),
    ).toMatchObject({ review_required: 1 });
    expect(
      target.native
        .prepare("SELECT count(*) n FROM plan_reminder_intents")
        .get(),
    ).toMatchObject({ n: 0 });
    expect(
      target.native.prepare("SELECT search_text FROM note_blocks").get(),
    ).toMatchObject({ search_text: noteSearchKey("Synthetic writing") });
  } finally {
    source.close();
    target.close();
    destination.close();
  }
});

it("D17 rejects malformed, duplicate, unknown, oversized and dangling input", async () => {
  const source = createTestDatabase();
  try {
    await seed(source);
    const wire = encodePortableBackup(await readPortableSnapshot(source.db));
    expect(() =>
      decodePortableBackup(
        wire.replace('"format":', '"\\u0066ormat":"mend-backup","format":'),
      ),
    ).toThrow();
    expect(() => decodePortableBackup(wire + "x")).toThrow();
    expect(() =>
      decodePortableBackup("[".repeat(10) + "]".repeat(10)),
    ).toThrow();
    expect(() =>
      decodePortableBackup("é".repeat(2 * 1024 * 1024 + 1)),
    ).toThrow();
    const wrong = JSON.parse(wire);
    wrong.records.note_blocks[0].note_id = "missing";
    expect(() => decodePortableBackup(JSON.stringify(wrong))).toThrow();
    wrong.records.note_blocks[0].note_id = "note";
    wrong.records.notes[0].unexpected = "private";
    expect(() => decodePortableBackup(JSON.stringify(wrong))).toThrow();
  } finally {
    source.close();
  }
});

it("D17 rolls back a failed candidate without modifying the source", async () => {
  const source = createTestDatabase(),
    target = createTestDatabase();
  try {
    await seed(source);
    await migrateDatabase(target.db, true);
    const snapshot = await readPortableSnapshot(source.db);
    target.failAfterRun("INSERT INTO note_blocks");
    await expect(
      stagePortableBackup(target.db, snapshot, { pauses: [], restDays: [] }),
    ).rejects.toThrow("Injected write failure");
    expect(
      target.native.prepare("SELECT count(*) n FROM notes").get(),
    ).toMatchObject({ n: 0 });
    expect(
      target.native.prepare("SELECT setup_complete FROM preferences").get(),
    ).toMatchObject({ setup_complete: 0 });
    expect((await readPortableSnapshot(source.db)).records.notes).toEqual(
      snapshot.records.notes,
    );
  } finally {
    source.close();
    target.close();
  }
});
