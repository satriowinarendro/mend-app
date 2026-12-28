import { localClock } from "../../features/today/rules";
import type { CapacityCommand } from "../../features/journal/types";
import { withProtectedDatabase } from "../database";
import {
  applyCapacityCommand,
  applyJournalCommand,
  captureCapacityLog,
  journalNeighbors,
  listJournalDays,
  readCapacityEvents,
  readJournal,
} from "../journalRepository";
import { migrateDatabase } from "../migrations";
import { createTestDatabase } from "./sqliteTestAdapter";

jest.mock("../database", () => ({ withProtectedDatabase: jest.fn() }));
jest.mock("expo-crypto", () => {
  const crypto =
    jest.requireActual<typeof import("node:crypto")>("node:crypto");
  let next = 0;
  return {
    randomUUID: () => "note-" + ++next,
    CryptoDigestAlgorithm: { SHA256: "SHA-256" },
    digestStringAsync: async (_algorithm: string, value: string) =>
      crypto.createHash("sha256").update(value).digest("hex"),
  };
});

let fixture: ReturnType<typeof createTestDatabase>;
beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 21, 12, 30, 0, 123));
  fixture = createTestDatabase();
  await migrateDatabase(fixture.db, true);
  let queue: Promise<unknown> = Promise.resolve();
  jest.mocked(withProtectedDatabase).mockImplementation((operation) => {
    const result = queue.then(() => operation(fixture.db));
    queue = result.catch(() => undefined);
    return result;
  });
});
afterEach(() => {
  fixture.close();
  jest.useRealTimers();
});

function current() {
  const { day, zone } = localClock(new Date());
  return { day, zone };
}

it("D12 / S02 / Q245–246 / Q256 commits distinct equal-time taps and deduplicates retries", async () => {
  const { day } = current();
  const first = captureCapacityLog("z-first", "enough");
  const second = captureCapacityLog("a-second", "enough");
  const [one, two] = await Promise.all([
    applyCapacityCommand(first),
    applyCapacityCommand(second),
  ]);
  expect(one.day).toBe(two.day);
  expect(await readCapacityEvents(day)).toEqual(two.capacityEvents);
  expect(two?.capacityEvents.map((event) => event.id)).toEqual([
    "a-second",
    "z-first",
  ]);
  expect(two?.capacityEvents[0]).toMatchObject({
    level: "enough",
    day,
    zone: first.zone,
    offsetMinutes: first.offsetMinutes,
    recordedAt: first.recordedAt,
    revision: 1,
  });
  expect((await applyCapacityCommand(first))?.capacityEvents).toHaveLength(2);
  await expect(
    applyCapacityCommand({ ...first, level: "low" }),
  ).rejects.toThrow("intent already used");
  expect(await listJournalDays()).toEqual([day]);
  expect(
    fixture.native.prepare("SELECT count(*) AS n FROM notes").get(),
  ).toMatchObject({ n: 1 });
});

it("D12 / Q261 corrects or removes exactly one historical event without changing its stamp or writing", async () => {
  const context = current();
  const first = captureCapacityLog("first", "low");
  await applyCapacityCommand(first);
  jest.setSystemTime(new Date(Date.now() + 60_000));
  const second = captureCapacityLog("second", "drained");
  await applyCapacityCommand(second);
  await applyJournalCommand({
    ...context,
    id: "thought",
    type: "appendText",
    blockId: "text",
    text: "Synthetic thought",
  });
  jest.setSystemTime(new Date(2026, 11, 22, 9));
  const correction: CapacityCommand = {
    ...context,
    zone: "Pacific/Auckland",
    id: "correct",
    type: "correct",
    eventId: "first",
    expectedRevision: 1,
    level: "plenty",
  };
  const changed = await applyCapacityCommand(correction);
  expect(changed?.capacityEvents[0]).toEqual({
    id: "first",
    level: "plenty",
    day: context.day,
    zone: first.zone,
    offsetMinutes: first.offsetMinutes,
    recordedAt: first.recordedAt,
    revision: 2,
  });
  const blocks = (await readJournal(context.day))?.blocks;
  expect(blocks?.[0]).toMatchObject({
    kind: "text",
    text: "Synthetic thought",
  });
  await expect(
    applyCapacityCommand({
      ...context,
      id: "stale-undo",
      type: "remove",
      eventId: "first",
      expectedRevision: 1,
    }),
  ).rejects.toMatchObject({ name: "JournalConflict" });
  const removed = await applyCapacityCommand({
    ...context,
    id: "undo-second",
    type: "remove",
    eventId: "second",
    expectedRevision: 1,
  });
  expect(removed?.capacityEvents.map((event) => event.id)).toEqual(["first"]);
  expect((await readJournal(context.day))?.blocks).toEqual(blocks);
  expect(
    (await applyCapacityCommand(second))?.capacityEvents.map(
      (event) => event.id,
    ),
  ).toEqual(["first"]);
  await expect(
    applyCapacityCommand({
      ...context,
      id: "stale-edit",
      type: "correct",
      eventId: "second",
      expectedRevision: 1,
      level: "low",
    }),
  ).rejects.toMatchObject({ name: "JournalConflict" });
});

it("D12 / Q262 includes capacity-only days once and skips emptied or archived days", async () => {
  const first = captureCapacityLog("first", "plenty");
  await applyCapacityCommand(first);
  jest.setSystemTime(new Date(2026, 11, 23, 10));
  const third = captureCapacityLog("third", "low");
  await applyCapacityCommand(third);
  const thirdDay = await readJournal(third.day);
  jest.setSystemTime(new Date(2026, 11, 25, 10));
  const fifth = captureCapacityLog("fifth", "enough");
  await applyCapacityCommand(fifth);
  expect(await listJournalDays()).toEqual([fifth.day, third.day, first.day]);
  expect(await journalNeighbors(third.day)).toEqual({
    previous: first.day,
    next: fifth.day,
  });
  await applyJournalCommand({
    day: third.day,
    zone: third.zone,
    id: "archive",
    type: "archive",
    expectedRevision: thirdDay!.revision,
  });
  expect(await journalNeighbors(first.day)).toEqual({
    previous: null,
    next: fifth.day,
  });
  await expect(
    applyCapacityCommand({
      day: third.day,
      zone: third.zone,
      id: "blocked",
      type: "remove",
      eventId: "third",
      expectedRevision: 1,
    }),
  ).rejects.toMatchObject({ name: "JournalConflict" });
  await applyCapacityCommand({
    day: first.day,
    zone: first.zone,
    id: "remove-first",
    type: "remove",
    eventId: "first",
    expectedRevision: 1,
  });
  expect(await listJournalDays()).toEqual([fifth.day]);
  expect(await journalNeighbors(third.day)).toEqual({
    previous: null,
    next: fifth.day,
  });
  expect((await readJournal(first.day))?.capacityEvents).toEqual([]);
  expect(await listJournalDays({ includeArchived: true })).toEqual([
    fifth.day,
    third.day,
  ]);
});

it("D12 / S06 binds a queued tap to its original day and permits safe retries after midnight", async () => {
  const command = captureCapacityLog("midnight", "low");
  const pending = applyCapacityCommand(command);
  jest.setSystemTime(new Date(2026, 11, 22, 0, 1));
  const saved = await pending;
  expect(saved?.day).toBe(command.day);
  expect(saved?.capacityEvents[0]).toMatchObject({
    recordedAt: command.recordedAt,
    zone: command.zone,
    offsetMinutes: command.offsetMinutes,
  });
  expect(await applyCapacityCommand({ ...command })).toEqual(saved);
  const forged = { ...command, id: "fresh-historical" };
  await expect(applyCapacityCommand(forged)).rejects.toThrow(
    "only be logged today",
  );
  expect(await readJournal(current().day)).toBeNull();
});

it("S02 / S06 rolls back event, journal and receipt together, then retries the original tap", async () => {
  const command = captureCapacityLog("retry", "drained");
  fixture.failAfterRun("INSERT INTO applied_journal_commands");
  await expect(applyCapacityCommand(command)).rejects.toThrow(
    "Injected write failure",
  );
  expect(await readJournal(command.day)).toBeNull();
  expect(
    fixture.native.prepare("SELECT count(*) AS n FROM capacity_events").get(),
  ).toMatchObject({ n: 0 });
  expect(
    fixture.native
      .prepare("SELECT count(*) AS n FROM applied_journal_commands")
      .get(),
  ).toMatchObject({ n: 0 });
  fixture.failAfterRun();
  jest.setSystemTime(new Date(2026, 11, 22, 0, 1));
  const result = await applyCapacityCommand(command);
  expect(result?.day).toBe(command.day);
  expect(result?.capacityEvents[0].recordedAt).toBe(command.recordedAt);
  expect(await applyCapacityCommand(command)).toEqual(result);
});

it("D12 / Q251 keeps capacity separate from practice, pause, plan and prose data", async () => {
  const context = current();
  await applyJournalCommand({
    ...context,
    id: "thought",
    type: "appendText",
    blockId: "text",
    text: "Private prose",
  });
  fixture.native.exec(`
    INSERT INTO practice_selections (id, sort_order, cue) VALUES ('listen.01', 0, 'Synthetic cue');
    INSERT INTO practice_periods
      (id, practice_id, slot, start_day, start_ms, start_zone, start_offset)
      VALUES ('period', 'listen.01', 0, '2026-12-21', 1000, 'UTC', 0);
    INSERT INTO pauses VALUES ('contact', 1000, NULL);
    INSERT INTO plans VALUES ('plan', 0, 1000, 1000, 1);
    INSERT INTO plan_versions
      (id, plan_id, source_start, active, anchor_day, title, due_minute, weekdays, promise)
      VALUES ('version', 'plan', '2026-12-21', 1, '2026-12-21', 'Synthetic plan', 600, 0, 1);
    INSERT INTO plan_occurrences
      (id, plan_id, version_id, source_day, source_key, due_day, due_minute)
      VALUES ('occurrence', 'plan', 'version', '2026-12-21', '2026-12-21', '2026-12-21', 600);
  `);
  const snapshot = () =>
    [
      "practice_selections",
      "practice_periods",
      "pauses",
      "day_choices",
      "plans",
      "plan_versions",
      "plan_occurrences",
      "note_blocks",
    ].map((table) => fixture.native.prepare(`SELECT * FROM ${table}`).all());
  const before = snapshot();
  const log = captureCapacityLog("capacity", "drained");
  await applyCapacityCommand(log);
  await applyCapacityCommand({
    ...context,
    id: "correct",
    type: "correct",
    eventId: log.id,
    expectedRevision: 1,
    level: "low",
  });
  await applyCapacityCommand({
    ...context,
    id: "remove",
    type: "remove",
    eventId: log.id,
    expectedRevision: 2,
  });
  expect(snapshot()).toEqual(before);
  expect((await readJournal(context.day))?.blocks[0]).toMatchObject({
    text: "Private prose",
  });
});

it("D03 rejects invalid level, zone, stamp and non-journal parents", async () => {
  const log = captureCapacityLog("log", "low");
  await expect(
    applyCapacityCommand({ ...log, offsetMinutes: 999 }),
  ).rejects.toThrow("only be logged today");
  await expect(
    applyCapacityCommand({ ...log, id: "bad-time", recordedAt: NaN }),
  ).rejects.toThrow("only be logged today");
  await expect(
    applyCapacityCommand({
      ...log,
      id: "bad-level",
      level: "unknown" as never,
    }),
  ).rejects.toThrow("Invalid capacity level");
  expect(() => applyCapacityCommand({ ...log, zone: "Not/AZone" })).toThrow(
    "Invalid journal zone",
  );
  fixture.native
    .exec(`INSERT INTO notes (id, kind, day, zone, creation_order, created_ms, updated_ms, revision)
    VALUES ('ordinary', 'ordinary', '2026-12-21', 'UTC', 99, 1, 1, 1)`);
  const insert = fixture.native.prepare(`INSERT INTO capacity_events
    (id, note_id, level, recorded_ms, zone, offset_minutes, created_ms, updated_ms, revision)
    VALUES ('event', 'ordinary', 'low', 1, 'UTC', 0, 1, 1, 1)`);
  expect(() => insert.run()).toThrow("Journal parent required");
  expect(await listJournalDays()).toEqual([]);
});

it("Q251 / S08 reads and changes capacity without loading private journal blocks", async () => {
  const context = current();
  await applyJournalCommand({
    ...context,
    id: "private",
    type: "appendText",
    blockId: "text",
    text: "Private prose",
  });
  fixture.failRead("FROM note_blocks");
  const log = captureCapacityLog("capacity", "enough");
  const result = await applyCapacityCommand(log);
  expect(Object.keys(result).sort()).toEqual(["capacityEvents", "day"]);
  expect(await readCapacityEvents(context.day)).toEqual(result.capacityEvents);
  await expect(
    applyCapacityCommand({
      ...context,
      id: "stale",
      type: "remove",
      eventId: log.id,
      expectedRevision: 2,
    }),
  ).rejects.toMatchObject({ name: "JournalConflict", current: null });
});
