import { getPractice } from "../../features/practices/catalog";
import { withProtectedDatabase } from "../database";
import { applyJournalCommand } from "../journalRepository";
import { migrateDatabase } from "../migrations";
import {
  readReviewHistory,
  readReviewPractices,
  readWeekReview,
  removeWeekAssessment,
  saveWeekAssessment,
} from "../reviewRepository";
import { createTestDatabase } from "./sqliteTestAdapter";

jest.mock("../database", () => ({ withProtectedDatabase: jest.fn() }));
jest.mock("expo-crypto", () => {
  const crypto =
    jest.requireActual<typeof import("node:crypto")>("node:crypto");
  return {
    randomUUID: () => crypto.randomUUID(),
    CryptoDigestAlgorithm: { SHA256: "SHA-256" },
    digestStringAsync: async (_algorithm: string, value: string) =>
      crypto.createHash("sha256").update(value).digest("hex"),
  };
});

let fixture: ReturnType<typeof createTestDatabase>;
const practiceId = "decisions.01";
const endDay = "2026-12-27";
const startDay = "2026-12-21";

function addAnswer(day: string, id: string, practice = practiceId, option = 0) {
  const definition = getPractice(practice)!;
  const choice = definition.checkIn.options[option];
  const prior = fixture.native
    .prepare("SELECT id FROM notes WHERE kind = 'journal' AND day = ?")
    .get(day);
  const noteId = (prior?.id as string | undefined) ?? "note-" + id;
  if (!prior)
    fixture.native
      .prepare(
        `INSERT INTO notes (id, kind, day, zone, creation_order, created_ms, updated_ms, revision)
       VALUES (?, 'journal', ?, 'UTC', ?, 100, 100, 1)`,
      )
      .run(noteId, day, Number(id));
  const position = fixture.native
    .prepare("SELECT count(*) AS n FROM note_blocks WHERE note_id = ?")
    .get(noteId)!.n as number;
  fixture.native
    .prepare(
      `INSERT INTO note_blocks
     (id, note_id, position, kind, practice_id, practice_label, question_version, question,
      answer_key, answer_label, answered_ms, created_ms, updated_ms, revision)
     VALUES (?, ?, ?, 'answer', ?, ?, ?, ?, ?, ?, 100, 100, 100, 1)`,
    )
    .run(
      "answer-" + id,
      noteId,
      position,
      practice,
      definition.label,
      definition.checkIn.version,
      definition.checkIn.question,
      choice.key,
      choice.label,
    );
}

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2027, 0, 5, 12));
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

it("F10 / Q175 / Q235 reads original answers and explicitly linked occurrences without changing sources", async () => {
  addAnswer("2026-12-21", "1");
  addAnswer("2026-12-22", "2", practiceId, 1);
  addAnswer("2026-12-23", "3");
  addAnswer("2026-12-24", "4", practiceId, 2);
  addAnswer("2026-12-21", "5", "listen.01");
  fixture.native.exec(`
    UPDATE note_blocks SET question_version = 1, question = 'Original question',
      answer_label = 'Original label' WHERE id = 'answer-1';
    INSERT INTO plans VALUES ('p', 1, 1, 1, 1), ('unlinked', 2, 1, 1, 1);
    INSERT INTO plan_versions
      (id, plan_id, source_start, active, anchor_day, title, weekdays, promise, practice_id)
      VALUES ('v', 'p', '2026-12-21', 1, '2026-12-21', 'Linked', 2, 1, 'decisions.01'),
      ('u', 'unlinked', '2026-12-21', 1, '2026-12-21', 'Unlinked', 0, 0, NULL);
    INSERT INTO plan_occurrences
      (id, plan_id, version_id, source_day, source_key, due_day, outcome, outcome_ms)
      VALUES ('r1', 'p', 'v', '2026-12-21', '2026-12-21', '2026-12-21', 'kept', 1),
      ('r2', 'p', 'v', '2026-12-22', '2026-12-22', '2026-12-22', NULL, NULL),
      ('r3', 'p', 'v', '2026-12-23', '2026-12-23', '2026-12-23', 'missed', 1),
      ('r4', 'unlinked', 'u', '2026-12-21', '2026-12-21', '2026-12-21', 'changed', 1);
    INSERT INTO plan_occurrence_overrides
      (occurrence_id, day, title, weekdays, promise, practice_id)
      VALUES ('r3', '2026-12-23', 'Explicitly unlinked', 0, 0, NULL);
    INSERT INTO note_plan_links VALUES ('note-1', 'unlinked');
  `);
  const changes = fixture.native.prepare("SELECT total_changes() AS n").get();
  const week = await readWeekReview(endDay, practiceId);
  expect(week.answers.map((a) => a.day)).toEqual([
    "2026-12-21",
    "2026-12-22",
    "2026-12-23",
    "2026-12-24",
  ]);
  expect(week.answers[0]).toMatchObject({
    noteId: "note-1",
    blockId: "answer-1",
    question: "Original question",
    answerLabel: "Original label",
    questionVersion: 1,
  });
  expect(week.plans.map((p) => [p.ref, p.outcome])).toEqual([
    ["r1", "kept"],
    ["r2", null],
  ]);
  expect(fixture.native.prepare("SELECT total_changes() AS n").get()).toEqual(
    changes,
  );
  expect(week.assessment).toBeNull();
  expect(await readWeekReview(endDay, null)).toMatchObject({
    answers: [],
    plans: [],
  });
});

it("Q217 / Q261: correcting and removing an old answer refreshes only its original week", async () => {
  addAnswer("2026-12-21", "1");
  addAnswer("2026-12-22", "2", "listen.01");
  addAnswer("2026-12-28", "3");
  await saveWeekAssessment(
    {
      startDay,
      endDay,
      practiceId,
      mode: "standalone",
      answerKey: "mixed",
      expectedRevision: null,
    },
    "impression",
  );
  const definition = getPractice(practiceId)!;
  const answer = {
    practiceId,
    practiceLabel: definition.label,
    questionVersion: definition.checkIn.version,
    question: definition.checkIn.question,
    answerKey: definition.checkIn.options[1].key,
    answerLabel: definition.checkIn.options[1].label,
  };
  await applyJournalCommand({
    id: "correct",
    day: "2026-12-21",
    zone: "UTC",
    type: "setAnswer",
    blockId: "answer-1",
    expectedRevision: 1,
    answer,
  });
  const corrected = await readWeekReview(endDay, practiceId);
  expect(corrected.answers).toHaveLength(1);
  expect(corrected.answers[0]).toMatchObject({
    day: startDay,
    answerKey: answer.answerKey,
  });
  expect(corrected.assessment).toMatchObject({
    answerKey: "mixed",
    revision: 1,
  });
  await applyJournalCommand({
    id: "remove",
    day: "2026-12-21",
    zone: "UTC",
    type: "removeAnswer",
    blockId: "answer-1",
    practiceId,
    expectedRevision: 2,
  });
  const removed = await readWeekReview(endDay, practiceId);
  expect(removed.answers).toEqual([]);
  expect(removed.assessment).toEqual(corrected.assessment);
  expect((await readWeekReview(endDay, "listen.01")).answers).toHaveLength(1);
  expect((await readWeekReview("2027-01-03", practiceId)).answers).toHaveLength(
    1,
  );
});

it("F10 / Q177 preserves comparative wording after source edits and prevents stale or repeated writes", async () => {
  addAnswer("2026-12-15", "1");
  const draft = {
    startDay,
    endDay,
    practiceId,
    mode: "comparison",
    answerKey: "same",
    expectedRevision: null,
  } as const;
  expect((await readWeekReview(endDay, practiceId)).referenceAvailable).toBe(
    true,
  );
  await saveWeekAssessment(draft, "save");
  await saveWeekAssessment(draft, "save");
  const saved = (await readWeekReview(endDay, practiceId)).assessment!;
  expect(saved).toMatchObject({
    mode: "comparison",
    answerKey: "same",
    answerLabel: "About the same",
    referenceStartDay: "2026-12-14",
    referenceEndDay: "2026-12-20",
    revision: 1,
  });
  fixture.native.exec("DELETE FROM note_blocks WHERE id = 'answer-1'");
  const after = await readWeekReview(endDay, practiceId);
  expect(after.referenceAvailable).toBe(false);
  expect(after.assessment).toEqual(saved);
  await saveWeekAssessment(
    { ...draft, answerKey: "harder", expectedRevision: 1 },
    "edit",
  );
  const edited = (await readWeekReview(endDay, practiceId)).assessment!;
  expect(edited).toMatchObject({
    question: saved.question,
    referenceStartDay: saved.referenceStartDay,
    answerKey: "harder",
    revision: 2,
  });
  await expect(
    saveWeekAssessment({ ...draft, expectedRevision: 1 }, "stale"),
  ).rejects.toThrow("changed");
  await removeWeekAssessment(startDay, endDay, practiceId, 2, "remove");
  await removeWeekAssessment(startDay, endDay, practiceId, 2, "remove");
  await saveWeekAssessment(draft, "save");
  expect((await readWeekReview(endDay, practiceId)).assessment).toBeNull();
  await expect(saveWeekAssessment(draft, "new-comparison")).rejects.toThrow(
    "Reference",
  );
  await saveWeekAssessment(
    { ...draft, mode: "standalone", answerKey: "unsure" },
    "new",
  );
  expect((await readWeekReview(endDay, practiceId)).assessment?.revision).toBe(
    4,
  );
  await expect(
    saveWeekAssessment({ ...draft, expectedRevision: 1 }, "old-edit"),
  ).rejects.toThrow("changed");
  await expect(
    saveWeekAssessment({ ...draft, answerKey: "hard" }, "wrong-mode"),
  ).rejects.toThrow("Invalid");
});

it("Q216 / Q217 includes answer, linked-plan, assessment and active-period history without filling gaps", async () => {
  addAnswer("2026-12-21", "1");
  addAnswer("2026-12-22", "2");
  addAnswer("2026-12-22", "3", "listen.01");
  fixture.native.exec(`
    INSERT INTO practice_selections (id, sort_order) VALUES ('decisions.01', 0);
    INSERT INTO practice_periods
      (id, practice_id, slot, start_day, start_ms, start_zone, start_offset, end_day, end_ms, end_zone, end_offset)
      VALUES ('period', 'decisions.01', 0, '2026-11-02', 1, 'UTC', 0,
       '2026-11-10', 864000001, 'UTC', 0);
  `);
  await saveWeekAssessment(
    {
      startDay: "2026-10-01",
      endDay: "2026-10-07",
      practiceId,
      mode: "standalone",
      answerKey: "manageable",
      expectedRevision: null,
    },
    "older",
  );
  expect(await readReviewPractices()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: practiceId,
        recordedDays: 2,
        active: false,
        saved: true,
      }),
      expect.objectContaining({
        id: "listen.01",
        recordedDays: 1,
        active: false,
        saved: false,
      }),
    ]),
  );
  const all = await readReviewHistory(practiceId, undefined, 2);
  expect(all.ranges.map((r) => r.endDay)).toEqual(["2026-12-27", "2026-11-15"]);
  expect(all.nextBefore).toBe("2026-11-15");
  const older = await readReviewHistory(practiceId, all.nextBefore!, 2);
  expect(older.ranges.map((r) => r.endDay)).toEqual([
    "2026-11-08",
    "2026-10-07",
  ]);
  expect(older.nextBefore).toBeNull();
});

it("rolls back impression and receipt together on failure", async () => {
  const draft = {
    startDay,
    endDay,
    practiceId,
    mode: "standalone",
    answerKey: "hard",
    expectedRevision: null,
  } as const;
  fixture.failAfterRun("INSERT INTO applied_assessment_commands");
  await expect(saveWeekAssessment(draft, "retry")).rejects.toThrow(
    "Injected write failure",
  );
  expect((await readWeekReview(endDay, practiceId)).assessment).toBeNull();
  fixture.failAfterRun();
  await saveWeekAssessment(draft, "retry");
  expect((await readWeekReview(endDay, practiceId)).assessment?.revision).toBe(
    1,
  );
});

it("Q216: paginates active periods on Sundays after a midweek current range", async () => {
  fixture.native.exec(`
    INSERT INTO practice_selections (id, sort_order) VALUES ('decisions.01', 0);
    INSERT INTO practice_periods
      (id, practice_id, slot, start_day, start_ms, start_zone, start_offset)
      VALUES ('period', 'decisions.01', 0, '2026-12-01', 1, 'UTC', 0);
  `);
  const ends: string[] = [];
  let cursor: string | undefined;
  for (let n = 0; n < 4; n++) {
    const page = await readReviewHistory(practiceId, cursor, 1);
    ends.push(page.ranges[0].endDay);
    if (page.nextBefore === null) break;
    if (cursor) expect(page.nextBefore < cursor).toBe(true);
    cursor = page.nextBefore;
  }
  expect(ends).toEqual([
    "2027-01-05",
    "2027-01-03",
    "2026-12-27",
    "2026-12-20",
  ]);
});

it("Q216: shows linked-plan-only weeks and excludes unlinked overrides from history", async () => {
  fixture.native.exec(`
    INSERT INTO plans VALUES ('p', 1, 1, 1, 1);
    INSERT INTO plan_versions
      (id, plan_id, source_start, active, anchor_day, title, weekdays, promise, practice_id)
      VALUES ('v', 'p', '2026-09-01', 1, '2026-09-01', 'Synthetic', 2, 0, 'decisions.01');
    INSERT INTO plan_occurrences
      (id, plan_id, version_id, source_day, source_key, due_day)
      VALUES ('r1', 'p', 'v', '2026-09-07', '2026-09-07', '2026-09-07'),
      ('r2', 'p', 'v', '2026-10-05', '2026-10-05', '2026-10-05');
    INSERT INTO plan_occurrence_overrides
      (occurrence_id, day, title, weekdays, promise, practice_id)
      VALUES ('r2', '2026-10-05', 'Unlinked', 0, 0, NULL);
  `);
  expect((await readReviewHistory(practiceId)).ranges).toEqual([
    { startDay: "2026-09-07", endDay: "2026-09-13" },
  ]);
  expect((await readWeekReview("2026-10-11", practiceId)).plans).toEqual([]);
});
