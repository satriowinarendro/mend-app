import type { NoteDraft } from "../../features/notes/types";
import { applyJournalCommand } from "../journalRepository";
import { withProtectedDatabase } from "../database";
import { migrateDatabase } from "../migrations";
import {
  applyNoteCommand,
  isPlanSourceNote,
  listNotePlans,
  listNotes,
  listNoteTags,
  listLinkablePlans,
  NoteConflict,
  readNoteDetail,
  readPlanNotes,
  readTodayNotes,
  saveNote,
} from "../noteRepository";
import {
  createPlan,
  readPlanOccurrence,
  recordPlanOutcome,
} from "../planRepository";
import { createTestDatabase } from "./sqliteTestAdapter";

jest.mock("../database", () => ({ withProtectedDatabase: jest.fn() }));
jest.mock("expo-crypto", () => {
  const crypto =
    jest.requireActual<typeof import("node:crypto")>("node:crypto");
  let next = 0;
  return {
    randomUUID: () => "generated-" + ++next,
    CryptoDigestAlgorithm: { SHA256: "SHA-256" },
    digestStringAsync: async (_algorithm: string, value: string) =>
      crypto.createHash("sha256").update(value).digest("hex"),
  };
});

let fixture: ReturnType<typeof createTestDatabase>;
const draft: NoteDraft = {
  day: "2026-12-21",
  zone: "UTC",
  body: "  A fictional preference for tea.\nKeep it cold.",
  title: null,
  category: "Preference",
  tags: ["Tea", "tea", "Family"],
  pinned: false,
  showOnToday: false,
};
const plan = {
  title: "Independently written plan",
  day: "2026-12-22",
  time: 600,
  weekdays: [],
  promise: false,
  reminderTime: null,
};

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-12-21T12:00:00Z"));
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

it("F06 / Q151-153 saves once, edits with revisions and requires separate Today opt-in", async () => {
  const [first, retry] = await Promise.all([
    saveNote(draft, "save"),
    saveNote(draft, "save"),
  ]);
  expect(retry).toEqual(first);
  expect(first.tags).toEqual(["Family", "Tea"]);
  expect(first.pinned).toBe(false);
  expect(await readTodayNotes()).toEqual([]);
  expect(await listNoteTags()).toEqual(["Family", "Tea"]);
  expect(
    fixture.native.prepare("SELECT count(*) n FROM plans").get(),
  ).toMatchObject({ n: 0 });
  await expect(saveNote({ ...draft, body: "Other" }, "save")).rejects.toThrow(
    "intent already used",
  );
  await expect(
    applyNoteCommand({
      id: "invalid",
      type: "showOnToday",
      noteId: first.id,
      expectedRevision: first.revision,
      enabled: true,
    }),
  ).rejects.toThrow("pinned");
  const pinned = await applyNoteCommand({
    id: "pin",
    type: "pin",
    noteId: first.id,
    expectedRevision: first.revision,
    pinned: true,
  });
  expect(await readTodayNotes()).toEqual([]);
  const shown = await applyNoteCommand({
    id: "show",
    type: "showOnToday",
    noteId: first.id,
    expectedRevision: pinned.revision,
    enabled: true,
  });
  expect((await readTodayNotes()).map((note) => note.id)).toEqual([first.id]);
  const edit = {
    ...draft,
    id: first.id,
    expectedRevision: shown.revision,
    body: "New writing",
    pinned: true,
    showOnToday: true,
  };
  const updated = await saveNote(edit, "edit");
  expect(updated.revision).toBe(shown.revision + 1);
  await expect(
    saveNote({ ...edit, body: "Stale" }, "stale"),
  ).rejects.toBeInstanceOf(NoteConflict);
  const unpinned = await applyNoteCommand({
    id: "unpin",
    type: "pin",
    noteId: first.id,
    expectedRevision: updated.revision,
    pinned: false,
  });
  expect(unpinned.showOnToday).toBe(false);
  expect(await readTodayNotes()).toEqual([]);
  expect(await saveNote(edit, "edit")).toEqual(unpinned);
});

it("D14 / F06 searches 500 notes literally, pages stably and separates three pins", async () => {
  fixture.native.exec("BEGIN");
  try {
    const addNote = fixture.native.prepare(
      "INSERT INTO notes (id,kind,day,zone,creation_order,created_ms,updated_ms,revision,pinned_ms,show_on_today,title,search_title) VALUES (?,'ordinary',?,'UTC',?,0,0,1,?,0,?,?)",
    );
    const addBlock = fixture.native.prepare(
      "INSERT INTO note_blocks (id,note_id,position,kind,body,search_text,created_ms,updated_ms,revision) VALUES (?,?,0,'text',?,?,0,0,1)",
    );
    const addTag = fixture.native.prepare(
      "INSERT INTO note_tags VALUES (?,?,?)",
    );
    for (let i = 0; i < 500; i++) {
      const id = "n" + String(i).padStart(3, "0");
      const day = new Date(Date.UTC(2026, 11, 21 - Math.floor(i / 3)))
        .toISOString()
        .slice(0, 10);
      const body =
        i === 406
          ? "x".repeat(400) + " Café 100%_ tea " + "y".repeat(300)
          : "Fictional detail " + i;
      addNote.run(id, day, i, i < 4 ? 1000 + i : null, null, null);
      addBlock.run("b" + i, id, body, body.toLowerCase());
      if (i === 406) addTag.run(id, "preference", "Preference");
    }
    fixture.native.exec("COMMIT");
  } catch (error) {
    fixture.native.exec("ROLLBACK");
    throw error;
  }
  const first = await listNotes({ limit: 17 });
  expect(first.total).toBe(500);
  expect(first.pinCount).toBe(4);
  expect(first.pins.map((note) => note.id)).toEqual(["n003", "n002", "n001"]);
  expect(first.items).toHaveLength(17);
  const ids = [...first.pins, ...first.items].map((note) => note.id);
  let cursor = first.nextCursor;
  while (cursor) {
    const page = await listNotes({ limit: 17, cursor });
    ids.push(...page.items.map((note) => note.id));
    cursor = page.nextCursor;
  }
  expect(ids).toHaveLength(500);
  expect(new Set(ids).size).toBe(500);
  expect(ids).toContain("n000");
  expect(Object.values(first.monthCounts).reduce((a, b) => a + b, 0)).toBe(497);
  const match = await listNotes({ search: "CAFÉ 100%_", tag: "PREFERENCE" });
  expect(match.total).toBe(1);
  expect(match.items[0].id).toBe("n406");
  expect(match.items[0].excerpt).toContain("Café 100%_");
  expect(match.items[0].excerpt.length).toBeLessThanOrEqual(200);
  expect((await listNotes({ search: "%_" })).total).toBe(1);
  expect((await listNotes({ search: "' OR 1=1 --" })).total).toBe(0);
  expect((await listNotes({ filter: "pinned" })).total).toBe(4);
  expect(
    (await listNotes({ from: "2026-12-20", through: "2026-12-21" })).total,
  ).toBe(6);
});

it("F06 / Q152 links by plan identity, hides archived previews and never changes the schedule", async () => {
  const note = await saveNote(draft, "save");
  // Opening and cancelling a draft has no repository side effect.
  expect(await listLinkablePlans(note.id)).toEqual([]);
  const item = await createPlan(plan, "create");
  expect((await listLinkablePlans(note.id)).map((p) => p.planId)).toEqual([
    item.planId,
  ]);
  const linked = await applyNoteCommand({
    id: "link",
    type: "link",
    noteId: note.id,
    expectedRevision: note.revision,
    planId: item.planId,
  });
  expect((await listNotePlans(note.id)).map((p) => p.planId)).toEqual([
    item.planId,
  ]);
  expect((await readPlanNotes(item.planId)).map((n) => n.id)).toEqual([
    note.id,
  ]);
  const archived = await applyNoteCommand({
    id: "archive",
    type: "archive",
    noteId: note.id,
    expectedRevision: linked.revision,
  });
  expect(await readPlanNotes(item.planId)).toEqual([]);
  expect((await listNotes({ search: "fictional" })).total).toBe(0);
  expect(
    (await listNotes({ filter: "archive", search: "fictional" })).total,
  ).toBe(1);
  expect(await readPlanOccurrence(item.ref)).toEqual(item);
  const restored = await applyNoteCommand({
    id: "restore",
    type: "restore",
    noteId: note.id,
    expectedRevision: archived.revision,
  });
  const unlinked = await applyNoteCommand({
    id: "unlink",
    type: "unlink",
    noteId: note.id,
    expectedRevision: restored.revision,
    planId: item.planId,
  });
  expect(unlinked.linked).toBe(false);
  expect(await readPlanNotes(item.planId)).toEqual([]);
  expect(await readPlanOccurrence(item.ref)).toEqual(item);
});

it("F06 shows matching original writing after Unicode lowercase expansion", async () => {
  const body =
    "İ".repeat(400) + " İstanbul distinctive phrase " + "z".repeat(250);
  await saveNote({ ...draft, body }, "unicode");
  const page = await listNotes({ search: "DISTINCTIVE PHRASE" });
  expect(page.total).toBe(1);
  expect(page.items[0].excerpt).toContain("İstanbul distinctive phrase");
  expect(page.items[0].excerpt.length).toBeLessThanOrEqual(200);
  const city = await listNotes({ search: "Istanbul" });
  expect(city.total).toBe(1);
  expect(city.items[0].excerpt).toContain("İstanbul");
});

it("F06 / F08 restricts plan source selection to active ordinary notes", async () => {
  const ordinary = await saveNote(draft, "ordinary");
  const journal = await applyJournalCommand({
    day: "2026-12-20",
    zone: "UTC",
    id: "write",
    type: "appendText",
    blockId: "text",
    text: "Private writing",
  });
  expect(await isPlanSourceNote(ordinary.id)).toBe(true);
  expect(await isPlanSourceNote(journal!.id)).toBe(false);
  expect(await isPlanSourceNote("missing")).toBe(false);
  await applyNoteCommand({
    id: "archive",
    type: "archive",
    noteId: ordinary.id,
    expectedRevision: ordinary.revision,
  });
  expect(await isPlanSourceNote(ordinary.id)).toBe(false);
});

it("F08 / D14 saves and links a confirmed new plan atomically and retries without duplication", async () => {
  const note = await saveNote(draft, "save");
  fixture.failAfterRun("INSERT OR IGNORE INTO note_plan_links");
  await expect(createPlan(plan, "new-plan", note.id)).rejects.toThrow(
    "Injected write failure",
  );
  for (const table of [
    "plans",
    "plan_versions",
    "plan_occurrences",
    "note_plan_links",
    "applied_plan_commands",
  ])
    expect(
      fixture.native.prepare("SELECT count(*) n FROM " + table).get(),
    ).toMatchObject({ n: 0 });
  expect(await readNoteDetail(note.id)).toEqual(note);
  fixture.failAfterRun();
  const [created, retry] = await Promise.all([
    createPlan(plan, "new-plan", note.id),
    createPlan(plan, "new-plan", note.id),
  ]);
  expect(retry).toEqual(created);
  expect((await readPlanNotes(created.planId)).map((n) => n.id)).toEqual([
    note.id,
  ]);
  expect(created.title).toBe(plan.title);
  await expect(createPlan(plan, "new-plan")).rejects.toThrow(
    "intent already used",
  );
  const archived = await applyNoteCommand({
    id: "archive",
    type: "archive",
    noteId: note.id,
    expectedRevision: note.revision + 1,
  });
  await expect(createPlan(plan, "invalid", archived.id)).rejects.toThrow(
    "unavailable",
  );
  expect(
    fixture.native.prepare("SELECT count(*) n FROM plans").get(),
  ).toMatchObject({ n: 1 });
});

it("F09 / F06 shares journal identity and keeps answers and capacity out of search and previews", async () => {
  const base = { day: "2026-12-20", zone: "UTC" };
  const journal = await applyJournalCommand({
    ...base,
    id: "write",
    type: "appendText",
    blockId: "text",
    text: "A remembered phrase in a journal",
  });
  expect(journal).not.toBeNull();
  fixture.native
    .prepare(
      "INSERT INTO note_blocks (id,note_id,position,kind,practice_id,practice_label,question_version,question,answer_key,answer_label,answered_ms,created_ms,updated_ms,revision) VALUES ('answer',?,1,'answer','p','Hidden practice',1,'Private question','hidden','Secret answer',0,0,0,1)",
    )
    .run(journal!.id);
  fixture.native
    .prepare(
      "INSERT INTO capacity_events VALUES ('cap',?,'drained',0,'UTC',0,0,0,1)",
    )
    .run(journal!.id);
  const page = await listNotes({
    filter: "journal",
    search: "REMEMBERED PHRASE",
  });
  expect(page.items.map((n) => n.id)).toEqual([journal!.id]);
  expect(page.items[0].excerpt).toBe("A remembered phrase in a journal");
  for (const search of [
    "Secret answer",
    "Private question",
    "Hidden practice",
    "drained",
  ])
    expect((await listNotes({ search })).total).toBe(0);
  const created = await createPlan(plan, "journal-plan", journal!.id);
  expect((await readPlanNotes(created.planId))[0].id).toBe(journal!.id);
  const current = await applyJournalCommand({
    ...base,
    id: "archive-journal",
    type: "archive",
    expectedRevision: journal!.revision + 1,
  });
  expect(current?.archived).toBe(true);
  expect(await readPlanNotes(created.planId)).toEqual([]);
  await expect(
    createPlan(plan, "archived-source", journal!.id),
  ).rejects.toThrow("unavailable");
  expect(await readPlanOccurrence(created.ref)).toEqual(created);
});

it("F09 / F06 rejects an empty journal as a source after its last writing is removed", async () => {
  const base = { day: "2026-12-19", zone: "UTC" };
  const journal = await applyJournalCommand({
    ...base,
    id: "write",
    type: "appendText",
    blockId: "text",
    text: "Temporary writing",
  });
  const item = await createPlan(plan, "journal-plan", journal!.id);
  await applyJournalCommand({
    ...base,
    id: "remove",
    type: "removeBlock",
    blockId: "text",
    expectedRevision: 1,
  });
  expect((await listNotes({ filter: "journal" })).total).toBe(0);
  expect(await readPlanNotes(item.planId)).toEqual([]);
  await expect(createPlan(plan, "empty-source", journal!.id)).rejects.toThrow(
    "unavailable",
  );
  expect(await readPlanOccurrence(item.ref)).toEqual(item);
});

it("F06 offers only open plans for new links while preserving historical links", async () => {
  const note = await saveNote(draft, "save");
  const open = await createPlan(plan, "open");
  const linked = await applyNoteCommand({
    id: "link",
    type: "link",
    noteId: note.id,
    expectedRevision: note.revision,
    planId: open.planId,
  });
  const done = await recordPlanOutcome(open.ref, "kept", open.revision, "done");
  expect(await listLinkablePlans(note.id)).toEqual([]);
  const other = await saveNote(draft, "other");
  expect(await listLinkablePlans(other.id)).toEqual([]);
  await expect(
    applyNoteCommand({
      id: "invalid-link",
      type: "link",
      noteId: other.id,
      expectedRevision: other.revision,
      planId: open.planId,
    }),
  ).rejects.toThrow("Only open plans");
  expect((await listNotePlans(linked.id)).map((p) => p.planId)).toEqual([
    open.planId,
  ]);
  expect((await readPlanNotes(open.planId)).map((n) => n.id)).toEqual([
    note.id,
  ]);
  expect(await readPlanOccurrence(open.ref)).toEqual(done);
});

it("F06 links an ongoing series between occurrences without generating a new one", async () => {
  const note = await saveNote(draft, "save");
  const recurring = await createPlan({ ...plan, weekdays: [2] }, "series");
  await recordPlanOutcome(recurring.ref, "kept", recurring.revision, "done");
  const before = fixture.native.prepare("SELECT * FROM plan_occurrences").all();
  const choices = await listLinkablePlans(note.id);
  expect(choices).toEqual([
    {
      planId: recurring.planId,
      ref: recurring.ref,
      title: plan.title,
      day: null,
      recurring: true,
    },
  ]);
  await applyNoteCommand({
    id: "link",
    type: "link",
    noteId: note.id,
    expectedRevision: note.revision,
    planId: recurring.planId,
  });
  expect(
    fixture.native.prepare("SELECT * FROM plan_occurrences").all(),
  ).toEqual(before);
});

it("F08 preserves the existing no-source create receipt fingerprint", async () => {
  const item = await createPlan(plan, "old-create");
  const crypto =
    jest.requireActual<typeof import("node:crypto")>("node:crypto");
  const fingerprint = crypto
    .createHash("sha256")
    .update(JSON.stringify(plan))
    .digest("hex");
  expect(
    fixture.native
      .prepare(
        "SELECT fingerprint, result_ref FROM applied_plan_commands WHERE id = 'old-create'",
      )
      .get(),
  ).toMatchObject({ fingerprint, result_ref: item.ref });
  expect(await createPlan(plan, "old-create")).toEqual(item);
});

it("F06 updates the search key with journal writing corrections", async () => {
  const base = { day: "2026-12-18", zone: "UTC" };
  await applyJournalCommand({
    ...base,
    id: "write",
    type: "appendText",
    blockId: "text",
    text: "Old CAFÉ detail",
  });
  expect((await listNotes({ search: "café" })).total).toBe(1);
  await applyJournalCommand({
    ...base,
    id: "edit",
    type: "updateText",
    blockId: "text",
    text: "New NAÏVE detail",
    expectedRevision: 1,
  });
  expect((await listNotes({ search: "café" })).total).toBe(0);
  expect((await listNotes({ search: "naïve" })).items[0].excerpt).toBe(
    "New NAÏVE detail",
  );
});
