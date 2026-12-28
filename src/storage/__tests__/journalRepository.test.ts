import { getPractice } from "../../features/practices/catalog";
import {
  templatePrompts,
  WRITING_TEMPLATES,
} from "../../features/journal/guidance";
import type {
  JournalAnswerSnapshot,
  JournalCommand,
} from "../../features/journal/types";
import { withProtectedDatabase } from "../database";
import {
  applyJournalCommand,
  journalNeighbors,
  listJournalDays,
  listJournalSummaries,
  readJournal,
  reserveJournalOffer,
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
const base = { day: "2026-12-21", zone: "UTC" };
function answerFor(id: string, option = 0): JournalAnswerSnapshot {
  const practice = getPractice(id)!;
  return {
    practiceId: id,
    practiceLabel: practice.label,
    questionVersion: practice.checkIn.version,
    question: practice.checkIn.question,
    answerKey: practice.checkIn.options[option].key,
    answerLabel: practice.checkIn.options[option].label,
  };
}

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 21, 12));
  fixture = createTestDatabase();
  await migrateDatabase(fixture.db, true);
  // Match the single protected database queue used by the application.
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

it("F09 / S03 shares one original day and preserves independent writing and answers", async () => {
  const first = {
    ...base,
    id: "write",
    type: "appendText",
    blockId: "text",
    text: "  Synthetic prose\n",
  } as const;
  const check: JournalCommand = {
    ...base,
    id: "check",
    type: "setAnswer",
    blockId: "answer",
    expectedRevision: null,
    answer: answerFor("decisions.01"),
  };
  const [written, answered] = await Promise.all([
    applyJournalCommand(first),
    applyJournalCommand(check),
    applyJournalCommand({
      ...base,
      zone: "Pacific/Auckland",
      id: "second",
      type: "appendText",
      blockId: "other-text",
      text: "More prose",
    }),
  ]);
  expect(written?.id).toBe(answered?.id);
  const day = (await readJournal(base.day))!;
  expect(day.zone).toBe("UTC");
  expect(day.blocks.map((block) => block.id)).toEqual([
    "text",
    "answer",
    "other-text",
  ]);
  expect(day.blocks.map((block) => block.position)).toEqual([0, 1, 2]);
  expect(day.blocks[0]).toMatchObject({
    kind: "text",
    text: "  Synthetic prose\n",
  });
  expect(day.blocks[1]).toMatchObject({
    kind: "answer",
    answer: answerFor("decisions.01"),
  });
  expect(await applyJournalCommand(first)).toEqual(day);
  await expect(
    applyJournalCommand({ ...first, text: "Changed intent" }),
  ).rejects.toThrow("intent already used");
  expect(
    fixture.native.prepare("SELECT count(*) AS n FROM notes").get(),
  ).toMatchObject({ n: 1 });
});

it("F09 / S03 rejects stale block edits and permits explicit retry against the new revision", async () => {
  await applyJournalCommand({
    ...base,
    id: "a",
    type: "appendText",
    blockId: "text",
    text: "First",
  });
  const update = {
    ...base,
    id: "b",
    type: "updateText",
    blockId: "text",
    text: "Second",
    expectedRevision: 1,
  } as const;
  await applyJournalCommand(update);
  await expect(
    applyJournalCommand({ ...update, id: "stale", text: "Draft" }),
  ).rejects.toMatchObject({
    name: "JournalConflict",
    current: {
      blocks: [expect.objectContaining({ text: "Second", revision: 2 })],
    },
  });
  const resolved = await applyJournalCommand({
    ...update,
    id: "resolve",
    expectedRevision: 2,
    text: "Draft",
  });
  expect(resolved?.blocks[0]).toMatchObject({ text: "Draft", revision: 3 });
  expect(
    fixture.native
      .prepare(
        "SELECT count(*) AS n FROM applied_journal_commands WHERE id = 'stale'",
      )
      .get(),
  ).toMatchObject({ n: 0 });
});

it("F09 / F10 preserves answer wording, ID and order and rejects stale edits after removal and recreation", async () => {
  await applyJournalCommand({
    ...base,
    id: "a",
    type: "appendText",
    blockId: "text",
    text: "Before",
  });
  await applyJournalCommand({
    ...base,
    id: "b",
    type: "setAnswer",
    blockId: "old-answer",
    answer: answerFor("decisions.01"),
    expectedRevision: null,
  });
  await applyJournalCommand({
    ...base,
    id: "c",
    type: "setAnswer",
    blockId: "other-answer",
    answer: answerFor("listen.01"),
    expectedRevision: null,
  });
  const changed = await applyJournalCommand({
    ...base,
    id: "d",
    type: "setAnswer",
    blockId: "old-answer",
    answer: {
      ...answerFor("decisions.01", 3),
      answerLabel: "It varied that day",
    },
    expectedRevision: 1,
  });
  expect(changed?.blocks.map((block) => block.id)).toEqual([
    "text",
    "old-answer",
    "other-answer",
  ]);
  expect(changed?.blocks[1]).toMatchObject({
    id: "old-answer",
    position: 1,
    revision: 2,
    kind: "answer",
    answer: {
      questionVersion: 2,
      answerKey: "mixed",
      answerLabel: "It varied that day",
    },
  });
  await applyJournalCommand({
    ...base,
    id: "e",
    type: "removeAnswer",
    practiceId: "decisions.01",
    blockId: "old-answer",
    expectedRevision: 2,
  });
  await applyJournalCommand({
    ...base,
    id: "f",
    type: "setAnswer",
    blockId: "new-answer",
    answer: answerFor("decisions.01"),
    expectedRevision: null,
  });
  await expect(
    applyJournalCommand({
      ...base,
      id: "g",
      type: "setAnswer",
      blockId: "old-answer",
      answer: answerFor("decisions.01", 1),
      expectedRevision: 1,
    }),
  ).rejects.toMatchObject({ name: "JournalConflict" });
  await expect(
    applyJournalCommand({
      ...base,
      id: "h",
      type: "removeAnswer",
      practiceId: "decisions.01",
      blockId: "old-answer",
      expectedRevision: 1,
    }),
  ).rejects.toMatchObject({ name: "JournalConflict" });
  await expect(
    applyJournalCommand({
      ...base,
      id: "reuse",
      type: "appendText",
      blockId: "old-answer",
      text: "No reuse",
    }),
  ).rejects.toThrow("already used");
  expect(
    (await readJournal(base.day))?.blocks.map((block) => block.id),
  ).toEqual(["text", "other-answer", "new-answer"]);
});

it("F09 inserts selected template lines atomically and removing a prompt leaves the prose", async () => {
  const prompts = templatePrompts(WRITING_TEMPLATES[0]);
  await applyJournalCommand({
    ...base,
    id: "template",
    type: "appendTemplate",
    blocks: [
      { blockId: "p0", prompt: prompts[0] },
      { blockId: "p2", prompt: prompts[2] },
    ],
  });
  await applyJournalCommand({
    ...base,
    id: "prose",
    type: "appendText",
    blockId: "text",
    text: "My own words",
    afterBlockId: "p0",
  });
  let day = await applyJournalCommand({
    ...base,
    id: "remove",
    type: "removeBlock",
    blockId: "p0",
    expectedRevision: 1,
  });
  expect(day?.blocks.map((block) => block.id)).toEqual(["text", "p2"]);
  day = await applyJournalCommand({
    ...base,
    id: "single",
    type: "appendTemplate",
    blocks: [{ blockId: "p1", prompt: prompts[1] }],
  });
  expect(day?.blocks.map((block) => block.id)).toEqual(["text", "p2", "p1"]);
  await expect(
    applyJournalCommand({
      ...base,
      id: "bad",
      type: "appendTemplate",
      blocks: [
        { blockId: "bad2", prompt: prompts[2] },
        { blockId: "bad0", prompt: prompts[0] },
      ],
    }),
  ).rejects.toThrow("Invalid journal template");
  expect(
    (await readJournal(base.day))?.blocks.map((block) => block.id),
  ).toEqual(["text", "p2", "p1"]);
});

it("F09 atomically inserts a time marker with writing and rolls back both on failure", async () => {
  const command: JournalCommand = {
    ...base,
    id: "write",
    type: "appendText",
    blockId: "text",
    text: "New words",
    marker: { id: "marker", text: "12:00 PM" },
  };
  fixture.failAfterRun("INSERT INTO applied_journal_commands");
  await expect(applyJournalCommand(command)).rejects.toThrow(
    "Injected write failure",
  );
  expect(await readJournal(base.day)).toBeNull();
  expect(
    fixture.native.prepare("SELECT count(*) AS n FROM journal_block_ids").get(),
  ).toMatchObject({ n: 0 });
  fixture.failAfterRun();
  const day = await applyJournalCommand(command);
  expect(day?.blocks.map((block) => [block.kind, block.id])).toEqual([
    ["marker", "marker"],
    ["text", "text"],
  ]);
  expect(await applyJournalCommand(command)).toEqual(day);
  expect(day?.lastWritingAt).toBe(Date.now());
});

it("F09 / Q262 skips empty and archived dates in history and requires restoration before editing", async () => {
  const write = (day: string, id: string) =>
    applyJournalCommand({
      ...base,
      day,
      id: "w-" + id,
      type: "appendText",
      blockId: id,
      text: "Writing",
    });
  await write("2026-12-19", "a");
  await write("2026-12-20", "b");
  await write("2026-12-21", "c");
  await write("2026-12-22", "d");
  await applyJournalCommand({
    ...base,
    day: "2026-12-20",
    id: "clear",
    type: "updateText",
    blockId: "b",
    text: "\u00a0\n",
    expectedRevision: 1,
  });
  const archived = await readJournal("2026-12-22");
  await applyJournalCommand({
    ...base,
    day: "2026-12-22",
    id: "archive",
    type: "archive",
    expectedRevision: archived!.revision,
  });
  expect(await listJournalDays()).toEqual(["2026-12-21", "2026-12-19"]);
  expect(await listJournalSummaries({ includeArchived: true })).toEqual([
    { day: "2026-12-22", archived: true },
    { day: "2026-12-21", archived: false },
    { day: "2026-12-19", archived: false },
  ]);
  expect(await journalNeighbors("2026-12-21")).toEqual({
    previous: "2026-12-19",
    next: null,
  });
  await expect(
    applyJournalCommand({
      ...base,
      day: "2026-12-22",
      id: "blocked",
      type: "appendText",
      blockId: "blocked",
      text: "New",
    }),
  ).rejects.toMatchObject({ name: "JournalConflict" });
  const current = (await readJournal("2026-12-22"))!;
  const restored = await applyJournalCommand({
    ...base,
    day: "2026-12-22",
    id: "restore",
    type: "restore",
    expectedRevision: current.revision,
  });
  expect(restored?.id).toBe(current.id);
  expect(await journalNeighbors("2026-12-21")).toEqual({
    previous: "2026-12-19",
    next: "2026-12-22",
  });
});

it("Q231 reserves only approved proactive prompts on the current local day without creating content", async () => {
  expect(await reserveJournalOffer(base.day, "reflection_prompts_04", 1)).toBe(
    true,
  );
  expect(await reserveJournalOffer(base.day, "reflection_prompts_05", 1)).toBe(
    false,
  );
  expect(await readJournal(base.day)).toBeNull();
  expect(await listJournalDays()).toEqual([]);
  expect(() =>
    reserveJournalOffer(base.day, "reflection_prompts_01", 1),
  ).toThrow("Unknown journal prompt");
  expect(() => reserveJournalOffer(base.day, "journal.neutral", 1)).toThrow(
    "Unknown journal prompt",
  );
  expect(() =>
    reserveJournalOffer(base.day, "reflection_prompts_04", 2),
  ).toThrow("Invalid prompt version");
  expect(
    await reserveJournalOffer("2026-12-22", "reflection_prompts_04", 1),
  ).toBe(false);
  jest.setSystemTime(new Date(2026, 11, 22, 0, 1));
  expect(await reserveJournalOffer(base.day, "reflection_prompts_04", 1)).toBe(
    false,
  );
  expect(
    await reserveJournalOffer("2026-12-22", "reflection_prompts_04", 1),
  ).toBe(true);
});

it("F09 binds edits to the original day and zone across midnight and travel", async () => {
  const first = await applyJournalCommand({
    ...base,
    id: "first",
    type: "appendText",
    blockId: "text",
    text: "Original",
  });
  jest.setSystemTime(new Date(2026, 11, 22, 0, 1));
  const edited = await applyJournalCommand({
    ...base,
    zone: "Pacific/Auckland",
    id: "edit",
    type: "updateText",
    blockId: "text",
    text: "Edited abroad",
    expectedRevision: 1,
  });
  expect(edited).toMatchObject({ id: first!.id, day: base.day, zone: "UTC" });
  const next = await applyJournalCommand({
    ...base,
    day: "2026-12-22",
    zone: "Pacific/Auckland",
    id: "next",
    type: "appendText",
    blockId: "next-text",
    text: "New day",
  });
  expect(next?.id).not.toBe(first?.id);
  expect(() =>
    applyJournalCommand({
      ...base,
      day: "2026-02-30",
      id: "bad",
      type: "appendText",
      blockId: "bad",
      text: "x",
    }),
  ).toThrow("Invalid journal date");
  expect(() =>
    applyJournalCommand({
      ...base,
      zone: "Not/AZone",
      id: "bad",
      type: "appendText",
      blockId: "bad",
      text: "x",
    }),
  ).toThrow("Invalid journal zone");
});

it("D03 enforces nonnull answer versions and journal-only parents in SQLite", async () => {
  await applyJournalCommand({
    ...base,
    id: "a",
    type: "appendText",
    blockId: "text",
    text: "Writing",
  });
  const note = (await readJournal(base.day))!;
  const insert = fixture.native.prepare(`INSERT INTO note_blocks
    (id, note_id, position, kind, practice_id, practice_label, question_version, question, answer_key, answer_label, answered_ms, created_ms, updated_ms, revision)
    VALUES (?, ?, ?, 'answer', 'practice', 'label', ?, 'question', 'key', 'label', 1, 1, 1, 1)`);
  expect(() => insert.run("null", note.id, 1, null)).toThrow();
  fixture.native
    .prepare(
      `INSERT INTO notes (id, kind, day, zone, creation_order, created_ms, updated_ms, revision)
    VALUES ('ordinary', 'ordinary', '2026-12-21', 'UTC', 99, 1, 1, 1)`,
    )
    .run();
  expect(() => insert.run("wrong-parent", "ordinary", 0, 1)).toThrow(
    "Journal parent required",
  );
});
