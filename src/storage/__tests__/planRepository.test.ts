import { withProtectedDatabase } from "../database";
import { migrateDatabase } from "../migrations";
import {
  createPlan,
  editPlan,
  readPlanDay,
  readPlanOccurrence,
  readTodayPlans,
  recordPlanOutcome,
} from "../planRepository";
import type { PlanDraft } from "../../features/plans/types";
import {
  addPlanDays,
  cleanPlanDraft,
  localPlanInstant,
  planWeekday,
} from "../../features/plans/rules";
import { createTestDatabase } from "./sqliteTestAdapter";
import { readNoteDetail, readPlanNotes, saveNote } from "../noteRepository";

jest.mock("../database", () => ({ withProtectedDatabase: jest.fn() }));
jest.mock("expo-crypto", () => {
  const crypto =
    jest.requireActual<typeof import("node:crypto")>("node:crypto");
  let id = 0;
  return {
    randomUUID: () => "test-id-" + ++id,
    CryptoDigestAlgorithm: { SHA256: "SHA-256" },
    digestStringAsync: async (_algorithm: string, value: string) =>
      crypto.createHash("sha256").update(value).digest("hex"),
  };
});

let fixture: ReturnType<typeof createTestDatabase>;
const base: PlanDraft = {
  title: "Fictional plan",
  day: "2026-12-21",
  time: 0,
  weekdays: [],
  promise: true,
  reminderTime: 60,
};

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 21, 12));
  fixture = createTestDatabase();
  await migrateDatabase(fixture.db, true);
  jest
    .mocked(withProtectedDatabase)
    .mockImplementation((operation) => operation(fixture.db));
});
afterEach(() => {
  fixture.close();
  jest.useRealTimers();
});

it("links only a deliberately selected practice and preserves reminder and note data", async () => {
  const note = await saveNote(
    {
      day: base.day!,
      zone: "UTC",
      body: "Fictional private source text",
      title: null,
      category: "Preference",
      tags: [],
      pinned: false,
      showOnToday: false,
    },
    "note",
  );
  const draft = {
    ...base,
    title: "Check my calendar first",
    time: 18 * 60,
    reminderTime: null,
    reminderOffsetMinutes: 15,
  };
  const unlinked = await createPlan(draft, "unlinked", note.id, true);
  const linkedNote = await readNoteDetail(note.id);
  expect(unlinked.practiceId).toBeUndefined();
  const originalIntent = fixture.native
    .prepare("SELECT * FROM plan_reminder_intents WHERE ref = ?")
    .get(unlinked.ref);
  const linked = await editPlan(
    unlinked.ref,
    { ...draft, practiceId: "reliable.02" },
    "this",
    unlinked.revision,
    "link",
  );
  expect(linked.practiceId).toBe("reliable.02");
  expect(
    fixture.native
      .prepare("SELECT * FROM plan_reminder_intents WHERE ref = ?")
      .get(unlinked.ref),
  ).toEqual(originalIntent);
  expect(linkedNote).toMatchObject({
    id: note.id,
    linked: true,
    excerpt: note.excerpt,
  });
  expect(await readNoteDetail(note.id)).toEqual(linkedNote);
  expect((await readPlanNotes(linked.planId)).map((n) => n.id)).toEqual([
    note.id,
  ]);
  expect(
    fixture.native.prepare("SELECT count(*) n FROM practice_periods").get(),
  ).toMatchObject({ n: 0 });
  expect(
    fixture.native.prepare("SELECT count(*) n FROM practice_selections").get(),
  ).toMatchObject({ n: 0 });
  const moved = await editPlan(
    linked.ref,
    { ...draft, practiceId: linked.practiceId, day: "2026-12-22" },
    "this",
    linked.revision,
    "move",
  );
  expect(moved.practiceId).toBe("reliable.02");
  expect(await readNoteDetail(note.id)).toEqual(linkedNote);
});

it("keeps explicit occurrence unlinking and historical series links across future edits", async () => {
  const daily = {
    ...base,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    practiceId: "reliable.02",
  };
  const first = await createPlan(daily, "linked-series");
  const second = (await readPlanDay("2026-12-22")).items[0];
  const third = (await readPlanDay("2026-12-23")).items[0];
  const unlinked = await editPlan(
    second.ref,
    { ...daily, day: second.day, practiceId: null },
    "this",
    first.revision,
    "unlink-one",
  );
  expect(unlinked.practiceId).toBeUndefined();
  expect((await readPlanOccurrence(second.ref))?.practiceId).toBeUndefined();
  const done = await recordPlanOutcome(
    third.ref,
    "kept",
    unlinked.revision,
    "done",
  );
  const changed = await editPlan(
    first.ref,
    { ...daily, practiceId: "reliable.03" },
    "future",
    done.revision,
    "new-series",
  );
  expect(changed.practiceId).toBe("reliable.03");
  expect((await readPlanOccurrence(second.ref))?.practiceId).toBeUndefined();
  expect(await readPlanOccurrence(third.ref)).toMatchObject({
    practiceId: "reliable.02",
    outcome: "kept",
  });
  expect((await readPlanDay("2026-12-24")).items[0].practiceId).toBe(
    "reliable.03",
  );
});

it("rejects new unavailable or paused connection links and retains historical links on edits", async () => {
  await expect(
    createPlan({ ...base, practiceId: "missing.99" }, "bad"),
  ).rejects.toThrow("Invalid plan");
  const first = await createPlan({ ...base, practiceId: "presence.01" }, "one");
  await fixture.db.runAsync(
    "INSERT INTO pauses (scope, start_ms, end_ms) VALUES ('contact', ?, NULL)",
    Date.now() - 1000,
  );
  await expect(
    createPlan({ ...base, practiceId: "listen.01" }, "paused"),
  ).rejects.toThrow("unavailable during pause");
  const retained = await editPlan(
    first.ref,
    { ...base, practiceId: "presence.01", title: "Changed title" },
    "this",
    first.revision,
    "retain",
  );
  expect(retained.practiceId).toBe("presence.01");
  await fixture.db.runAsync(
    "UPDATE plan_occurrence_overrides SET practice_id = ? WHERE occurrence_id = ?",
    "retired.01",
    first.ref,
  );
  const historical = await readPlanOccurrence(first.ref);
  expect(historical?.practiceId).toBe("retired.01");
  const edited = await editPlan(
    first.ref,
    { ...base, practiceId: "retired.01", title: "Retain history" },
    "this",
    retained.revision,
    "historical",
  );
  expect(edited.practiceId).toBe("retired.01");
  await expect(
    editPlan(
      first.ref,
      { ...base, practiceId: "invented.01" },
      "this",
      edited.revision,
      "invent",
    ),
  ).rejects.toThrow("Practice unavailable");
  expect(
    (
      await editPlan(
        first.ref,
        { ...base, practiceId: "reliable.02" },
        "this",
        edited.revision,
        "private",
      )
    ).practiceId,
  ).toBe("reliable.02");
});

it("D11 / F03 distinguishes midnight, Anytime and Later, and preserves simultaneous creation order", async () => {
  const midnight = await createPlan(base, "one");
  const anytime = await createPlan(
    { ...base, time: null, reminderTime: null, promise: false },
    "two",
  );
  const later = await createPlan(
    { ...base, day: null, time: null, reminderTime: null },
    "three",
  );
  const second = await createPlan(base, "four");
  const view = await readPlanDay(base.day!);
  expect(view.items.map((item) => item.ref)).toEqual([
    midnight.ref,
    second.ref,
    anytime.ref,
  ]);
  expect(view.items.map((item) => item.time)).toEqual([0, 0, null]);
  expect(view.later.map((item) => item.ref)).toEqual([later.ref]);
  expect(view.routines).toEqual([]);
  expect(midnight.reminderTime).toBe(60);
});

it("F03 / F07 retries one intent, rejects reuse and stale edits, and records exactly one explicit outcome", async () => {
  const item = await createPlan(base, "create");
  expect(await createPlan(base, "create")).toEqual(item);
  await expect(
    createPlan({ ...base, title: "Other" }, "create"),
  ).rejects.toThrow("intent already used");
  const edited = await editPlan(
    item.ref,
    { ...base, time: 120 },
    "this",
    item.revision,
    "edit",
  );
  expect(edited.time).toBe(120);
  expect(edited.reminderTime).toBe(60);
  expect(
    await editPlan(
      item.ref,
      { ...base, time: 120 },
      "this",
      item.revision,
      "edit",
    ),
  ).toEqual(edited);
  await expect(
    editPlan(item.ref, base, "this", item.revision, "stale"),
  ).rejects.toThrow("Plan changed");
  const done = await recordPlanOutcome(
    item.ref,
    "kept",
    edited.revision,
    "outcome",
  );
  expect(done.outcome).toBe("kept");
  expect(
    await recordPlanOutcome(item.ref, "kept", edited.revision, "outcome"),
  ).toEqual(done);
  await expect(
    recordPlanOutcome(item.ref, "missed", done.revision, "second"),
  ).rejects.toThrow("already recorded");
  expect(
    fixture.native
      .prepare("SELECT count(*) AS n FROM applied_plan_commands")
      .get(),
  ).toMatchObject({ n: 3 });
});

it("D10 preserves original slots, moved exceptions and outcomes across successive future edits", async () => {
  const daily = { ...base, weekdays: [0, 1, 2, 3, 4, 5, 6] };
  const first = await createPlan(daily, "series");
  const next = (await readPlanDay("2026-12-22")).items[0];
  const third = (await readPlanDay("2026-12-23")).items[0];
  const fourth = (await readPlanDay("2026-12-24")).items[0];
  const moved = await editPlan(
    next.ref,
    { ...daily, day: "2026-12-25", time: 1439 },
    "this",
    first.revision,
    "move",
  );
  expect(moved.sourceDay).toBe("2026-12-22");
  expect((await readPlanDay("2026-12-22")).items).toEqual([]);
  expect(
    (await readPlanDay("2026-12-25")).items.filter((x) => x.ref === next.ref),
  ).toHaveLength(1);
  const done = await recordPlanOutcome(
    fourth.ref,
    "changed",
    moved.revision,
    "done",
  );
  const pivot = await editPlan(
    third.ref,
    { ...daily, title: "New rule", day: "2026-12-23", weekdays: [1, 3, 5] },
    "future",
    done.revision,
    "future",
  );
  expect(pivot.ref).toBe(third.ref);
  expect((await readPlanOccurrence(first.ref))?.title).toBe("Fictional plan");
  expect((await readPlanOccurrence(next.ref))?.day).toBe("2026-12-25");
  expect((await readPlanOccurrence(fourth.ref))?.outcome).toBe("changed");
  expect((await readPlanDay("2026-12-26")).items).toHaveLength(0);
  const friday = (await readPlanDay("2026-12-25")).items.find(
    (x) => x.title === "New rule",
  )!;
  const again = await editPlan(
    friday.ref,
    { ...daily, title: "Third rule", day: "2026-12-25", weekdays: [5] },
    "future",
    pivot.revision,
    "again",
  );
  const same = await editPlan(
    again.ref,
    { ...daily, title: "Final rule", day: "2026-12-25", weekdays: [5] },
    "future",
    again.revision,
    "same-pivot",
  );
  expect(same.ref).toBe(friday.ref);
  expect((await readPlanDay("2027-01-01")).items.map((x) => x.title)).toEqual([
    "Final rule",
  ]);
  expect((await readPlanOccurrence(fourth.ref))?.outcome).toBe("changed");
});

it("D10 catches up promises without inventing misses or an optional routine backlog", async () => {
  const daily = { ...base, weekdays: [0, 1, 2, 3, 4, 5, 6] };
  await createPlan(daily, "promise");
  await createPlan({ ...daily, title: "Optional", promise: false }, "optional");
  await createPlan({ ...base, title: "One-time", promise: false }, "single");
  jest.setSystemTime(new Date(2026, 11, 28, 12));
  const view = await readPlanDay("2026-12-28");
  expect(view.earlierOpen).toHaveLength(8);
  expect(view.earlierOpen.filter((x) => x.title === "Optional")).toHaveLength(
    0,
  );
  expect(view.earlierOpen.every((x) => x.outcome === null)).toBe(true);
  expect(view.routines).toHaveLength(2);
  expect(view.items).toHaveLength(2);
  expect((await readPlanDay("2026-12-28")).earlierOpen).toEqual(
    view.earlierOpen,
  );
  expect(
    fixture.native
      .prepare(
        "SELECT count(*) AS n FROM plan_occurrences WHERE outcome IS NOT NULL",
      )
      .get(),
  ).toMatchObject({ n: 0 });
});

it("D10 resumes bounded catch-up after a rolled-back cursor and reports pending work", async () => {
  await createPlan({ ...base, weekdays: [0, 1, 2, 3, 4, 5, 6] }, "long");
  const day = addPlanDays(base.day!, 1200);
  jest.setSystemTime(new Date(day + "T12:00:00"));
  fixture.failAfterRun("UPDATE plan_versions SET next_source_day");
  await expect(readPlanDay(day)).rejects.toThrow("Injected write failure");
  expect(
    fixture.native.prepare("SELECT count(*) AS n FROM plan_occurrences").get(),
  ).toMatchObject({ n: 1 });
  expect(
    fixture.native.prepare("SELECT next_source_day FROM plan_versions").get(),
  ).toMatchObject({ next_source_day: base.day });
  fixture.failAfterRun();
  const partial = await readPlanDay(day);
  expect(partial.catchUpPending).toBe(true);
  const complete = await readPlanDay(day);
  expect(complete.catchUpPending).toBeUndefined();
  expect(complete.earlierOpen).toHaveLength(1200);
  expect(complete.earlierOpen.every((x) => x.outcome === null)).toBe(true);
});

it("keeps the Later reference when turning it into a routine", async () => {
  const later = await createPlan(
    { ...base, day: null, time: null, reminderTime: null },
    "later",
  );
  const edited = await editPlan(
    later.ref,
    { ...base, weekdays: [1] },
    "future",
    later.revision,
    "schedule",
  );
  expect(edited.ref).toBe(later.ref);
  expect(edited.sourceDay).toBeNull();
  expect((await readPlanDay(base.day!)).items).toHaveLength(1);
  expect((await readPlanDay("2026-12-28")).items).toHaveLength(1);
  const moved = await editPlan(
    edited.ref,
    { ...base, day: "2026-12-23", weekdays: [3] },
    "future",
    edited.revision,
    "move-series",
  );
  expect(moved.ref).toBe(later.ref);
  expect((await readPlanDay("2026-12-22")).items).toHaveLength(0);
  expect((await readPlanDay("2026-12-23")).items.map((x) => x.ref)).toEqual([
    later.ref,
  ]);
  expect((await readPlanDay("2026-12-28")).items).toHaveLength(0);
  expect((await readPlanDay("2026-12-30")).items).toHaveLength(1);
});

it("rolls back a failed save and its receipt together", async () => {
  fixture.failAfterRun("INSERT INTO applied_plan_commands");
  await expect(createPlan(base, "retry")).rejects.toThrow(
    "Injected write failure",
  );
  expect(
    fixture.native.prepare("SELECT count(*) AS n FROM plans").get(),
  ).toMatchObject({ n: 0 });
  expect(
    fixture.native
      .prepare("SELECT count(*) AS n FROM applied_plan_commands")
      .get(),
  ).toMatchObject({ n: 0 });
  fixture.failAfterRun();
  expect((await createPlan(base, "retry")).title).toBe(base.title);
});

it("validates local dates, independent times and calendar arithmetic", () => {
  expect(addPlanDays("2028-02-28", 1)).toBe("2028-02-29");
  expect(planWeekday("2026-12-21")).toBe(1);
  expect(() => cleanPlanDraft({ ...base, day: "2026-02-30" })).toThrow();
  expect(() => cleanPlanDraft({ ...base, day: null })).toThrow();
  expect(() => cleanPlanDraft({ ...base, time: 1440 })).toThrow();
  expect(() => cleanPlanDraft({ ...base, weekdays: [1, 1] })).toThrow();
  if (Intl.DateTimeFormat().resolvedOptions().timeZone === "America/New_York") {
    expect(localPlanInstant("2027-03-14", 150)).toBeNull();
    expect(() =>
      cleanPlanDraft({ ...base, day: "2027-03-14", time: 150 }),
    ).toThrow("valid local time");
    expect(localPlanInstant("2027-11-07", 90)).toBe(
      Date.parse("2027-11-07T01:30:00-04:00"),
    );
  }
});

it("D10 starts a new routine on its first selected weekday", async () => {
  // The anchor is Monday and the first selected day is Thursday.
  const item = await createPlan({ ...base, weekdays: [4] }, "thursday");
  expect(item.day).toBe("2026-12-24");
  expect(item.sourceDay).toBe("2026-12-24");
  expect((await readPlanDay("2026-12-21")).items).toEqual([]);
  expect((await readPlanDay("2026-12-24")).items).toHaveLength(1);
  expect((await readPlanDay("2026-12-31")).items).toHaveLength(1);
  expect(
    fixture.native.prepare("SELECT source_start FROM plan_versions").get(),
  ).toMatchObject({ source_start: "2026-12-21" });
});

it("D10 shows the next regular routine when today's occurrence moves far away", async () => {
  const daily = { ...base, weekdays: [0, 1, 2, 3, 4, 5, 6], promise: false };
  const item = await createPlan(daily, "daily");
  await editPlan(
    item.ref,
    { ...daily, day: "2027-06-01" },
    "this",
    item.revision,
    "move",
  );
  const view = await readPlanDay("2026-12-21");
  expect(view.routines).toHaveLength(1);
  expect(view.routines[0].day).toBe("2026-12-22");
  expect(view.routines[0].ref).not.toBe(item.ref);
});

it("keeps the original fixed instant and zone on a title or reminder edit", async () => {
  const item = await createPlan(base, "fixed");
  expect(item.fixedInstant).toBe(localPlanInstant(base.day!, base.time!));
  expect(item.fixedZone).toBeTruthy();
  const edited = await editPlan(
    item.ref,
    { ...base, title: "Renamed", reminderTime: 120 },
    "this",
    item.revision,
    "rename",
  );
  expect(edited.fixedInstant).toBe(item.fixedInstant);
  expect(edited.fixedZone).toBe(item.fixedZone);
  const future = await editPlan(
    edited.ref,
    { ...base, title: "Renamed again" },
    "future",
    edited.revision,
    "rename-future",
  );
  expect(future.fixedInstant).toBe(item.fixedInstant);
  expect(future.fixedZone).toBe(item.fixedZone);
});

it("D11 / F04 reads Today without materializing a future routine or including Later", async () => {
  const daily = await createPlan(
    { ...base, weekdays: [0, 1, 2, 3, 4, 5, 6], promise: false },
    "daily",
  );
  await recordPlanOutcome(daily.ref, "kept", daily.revision, "complete");
  await createPlan(
    { ...base, day: null, time: null, reminderTime: null },
    "later",
  );
  const view = await readTodayPlans(base.day!);
  expect(view.items.map((x) => [x.ref, x.outcome])).toEqual([
    [daily.ref, "kept"],
  ]);
  expect(view).not.toHaveProperty("later");
  expect(view).not.toHaveProperty("routines");
  expect(
    fixture.native.prepare("SELECT count(*) AS n FROM plan_occurrences").get(),
  ).toMatchObject({ n: 2 });
  await expect(readTodayPlans("2026-12-22")).rejects.toThrow(
    "Plan day changed",
  );
  expect(
    fixture.native.prepare("SELECT count(*) AS n FROM plan_occurrences").get(),
  ).toMatchObject({ n: 2 });
});

it("D10 / F07 carries only unresolved promises into Today review across midnight", async () => {
  const promise = await createPlan(
    { ...base, weekdays: [1, 2, 3, 4, 5, 6, 0] },
    "promise",
  );
  const optional = await createPlan(
    { ...base, promise: false, weekdays: [0, 1, 2, 3, 4, 5, 6] },
    "optional",
  );
  const missed = await createPlan(
    { ...base, title: "Explicit outcome" },
    "missed",
  );
  await recordPlanOutcome(missed.ref, "missed", missed.revision, "mark-missed");
  jest.setSystemTime(new Date(2026, 11, 22, 0, 1));
  const today = await readTodayPlans("2026-12-22");
  expect(today.earlierOpen.map((x) => [x.ref, x.outcome])).toEqual([
    [promise.ref, null],
  ]);
  expect(today.items.map((x) => x.planId)).toEqual([
    promise.planId,
    optional.planId,
  ]);
  expect((await readPlanOccurrence(missed.ref))?.outcome).toBe("missed");
  expect((await readTodayPlans("2026-12-22")).earlierOpen).toEqual(
    today.earlierOpen,
  );
  expect((await readPlanDay("2026-12-22")).items).toEqual(today.items);
});

it("F11: V7 legacy command retries and exact intent survive the V8 upgrade", async () => {
  const original = await createPlan(base, "legacy-create", undefined, true);
  const edited = await editPlan(
    original.ref,
    { ...base, title: "Renamed" },
    "this",
    original.revision,
    "legacy-edit",
  );
  const intent = fixture.native
    .prepare("SELECT * FROM plan_reminder_intents")
    .all();
  const receipts = fixture.native
    .prepare("SELECT * FROM applied_plan_commands ORDER BY id")
    .all();
  fixture.native.exec(`
    DROP TABLE daily_check_in_intents;
    DROP TABLE daily_check_in;
    DROP TABLE plan_reminder_choices;
    DROP TABLE legacy_context;
    ALTER TABLE plan_versions DROP COLUMN reminder_review_required;
    ALTER TABLE plan_occurrence_overrides DROP COLUMN reminder_review_required;
    DROP TABLE applied_assessment_commands;
    DROP TABLE assessment_revisions;
    DROP TABLE assessments;
    DROP INDEX plan_version_practice;
    DROP INDEX plan_override_practice;
    ALTER TABLE plan_versions DROP COLUMN practice_id;
    ALTER TABLE plan_occurrence_overrides DROP COLUMN practice_id;
    DROP TABLE reminder_coverage;
    DROP INDEX plan_reminder_expiry;
    DROP TABLE applied_transition_commands;
    DROP TABLE transition_reminder_intents;
    DROP TABLE transition_reminders;
    DROP TABLE applied_reminder_snoozes;
    ALTER TABLE plan_versions DROP COLUMN reminder_active;
    ALTER TABLE plan_occurrence_overrides DROP COLUMN reminder_active;
    ALTER TABLE plan_reminder_intents DROP COLUMN snooze_ms;
    ALTER TABLE plan_versions DROP COLUMN reminder_offset_minutes;
    ALTER TABLE plan_occurrence_overrides DROP COLUMN reminder_offset_minutes;
    PRAGMA user_version = 7;
  `);
  await migrateDatabase(fixture.db, false);
  expect(await createPlan(base, "legacy-create", undefined, true)).toEqual(
    edited,
  );
  expect(
    await editPlan(
      original.ref,
      { ...base, title: "Renamed" },
      "this",
      original.revision,
      "legacy-edit",
    ),
  ).toEqual(edited);
  expect(
    fixture.native.prepare("SELECT * FROM plan_reminder_intents").all(),
  ).toEqual(intent);
  expect(
    fixture.native
      .prepare("SELECT * FROM applied_plan_commands ORDER BY id")
      .all(),
  ).toEqual(receipts);
});
