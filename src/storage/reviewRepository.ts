import type { SQLiteDatabase } from "expo-sqlite";
import * as Crypto from "expo-crypto";
import { getPractice } from "../features/practices/catalog";
import {
  addPlanDays,
  planWeekday,
  requirePlanDay,
} from "../features/plans/rules";
import type { PlanOutcome } from "../features/plans/types";
import {
  IMPRESSION_OPTIONS,
  IMPRESSION_QUESTIONS,
  type ImpressionKey,
  type ImpressionMode,
  type ReviewAnswer,
  type ReviewAssessment,
  type ReviewAssessmentDraft,
  type ReviewHistoryPage,
  type ReviewPlan,
  type ReviewPractice,
  type ReviewRange,
  type ReviewWeek,
} from "../features/review/types";
import { localClock } from "../features/today/rules";
import { withProtectedDatabase } from "./database";

interface AnswerRow {
  day: string;
  note_id: string;
  block_id: string;
  archived: number;
  practice_id: string;
  practice_label: string;
  question_version: number;
  question: string;
  answer_key: string;
  answer_label: string;
}
interface AssessmentRow {
  practice_id: string;
  start_day: string;
  end_day: string;
  mode: ImpressionMode;
  question: string;
  answer_key: ImpressionKey;
  answer_label: string;
  reference_start_day: string | null;
  reference_end_day: string | null;
  revision: number;
}

function requirePracticeId(id: string): void {
  if (typeof id !== "string" || !id.length || id.length > 200)
    throw new Error("Invalid practice ID");
}

function rangeEnding(endDay: string): ReviewRange {
  requirePlanDay(endDay);
  return { startDay: addPlanDays(endDay, -6), endDay };
}

function assessmentFromRow(row: AssessmentRow): ReviewAssessment {
  return {
    practiceId: row.practice_id,
    startDay: row.start_day,
    endDay: row.end_day,
    mode: row.mode,
    question: row.question,
    answerKey: row.answer_key,
    answerLabel: row.answer_label,
    referenceStartDay: row.reference_start_day,
    referenceEndDay: row.reference_end_day,
    revision: row.revision,
  };
}

async function assessmentFor(
  db: SQLiteDatabase,
  practiceId: string,
  endDay: string,
): Promise<ReviewAssessment | null> {
  const row = await db.getFirstAsync<AssessmentRow>(
    "SELECT * FROM assessments WHERE practice_id = ? AND end_day = ?",
    practiceId,
    endDay,
  );
  return row ? assessmentFromRow(row) : null;
}

async function hasReference(
  db: SQLiteDatabase,
  practiceId: string,
  startDay: string,
): Promise<boolean> {
  if (startDay < "1900-01-08") return false;
  const row = await db.getFirstAsync<{ found: number }>(
    `SELECT 1 AS found FROM note_blocks b JOIN notes n ON n.id = b.note_id
     WHERE n.kind = 'journal' AND b.kind = 'answer' AND b.practice_id = ?
       AND n.day BETWEEN ? AND ? LIMIT 1`,
    practiceId,
    addPlanDays(startDay, -7),
    addPlanDays(startDay, -1),
  );
  return !!row;
}

/** Read original sources only. This never generates, changes or catches up plans. */
export function readWeekReview(
  endDay: string,
  practiceId: string | null,
): Promise<ReviewWeek> {
  const range = rangeEnding(endDay);
  if (practiceId !== null) requirePracticeId(practiceId);
  return withProtectedDatabase(async (db) => {
    if (practiceId === null)
      return {
        ...range,
        answers: [],
        plans: [],
        assessment: null,
        referenceAvailable: false,
      };
    const rows = await db.getAllAsync<AnswerRow>(
      `SELECT n.day, n.id AS note_id, b.id AS block_id, n.archived_ms IS NOT NULL AS archived,
        b.practice_id, b.practice_label,
        b.question_version, b.question, b.answer_key, b.answer_label
       FROM note_blocks b JOIN notes n ON n.id = b.note_id
       WHERE n.kind = 'journal' AND b.kind = 'answer' AND b.practice_id = ?
         AND n.day BETWEEN ? AND ?
       ORDER BY n.day, b.position, b.id`,
      practiceId,
      range.startDay,
      range.endDay,
    );
    const answers: ReviewAnswer[] = rows.map((r) => ({
      day: r.day,
      noteId: r.note_id,
      blockId: r.block_id,
      archived: r.archived === 1,
      practiceId: r.practice_id,
      practiceLabel: r.practice_label,
      questionVersion: r.question_version,
      question: r.question,
      answerKey: r.answer_key,
      answerLabel: r.answer_label,
    }));
    const planRows = await db.getAllAsync<{
      id: string;
      plan_id: string;
      day: string;
      title: string;
      outcome: PlanOutcome | null;
    }>(
      `SELECT o.id, o.plan_id, o.due_day AS day, o.outcome,
        CASE WHEN x.occurrence_id IS NULL THEN v.title ELSE x.title END AS title
       FROM plan_occurrences o
       JOIN plan_versions v ON v.id = o.version_id AND v.plan_id = o.plan_id
       LEFT JOIN plan_occurrence_overrides x ON x.occurrence_id = o.id
       WHERE o.due_day BETWEEN ? AND ?
         AND CASE WHEN x.occurrence_id IS NULL THEN v.practice_id ELSE x.practice_id END = ?
       ORDER BY o.due_day, o.due_minute, o.plan_id, o.id`,
      range.startDay,
      range.endDay,
      practiceId,
    );
    const plans: ReviewPlan[] = planRows.map((r) => ({
      ref: r.id,
      planId: r.plan_id,
      practiceId,
      day: r.day,
      title: r.title,
      outcome: r.outcome,
    }));
    return {
      ...range,
      answers,
      plans,
      assessment: await assessmentFor(db, practiceId, endDay),
      referenceAvailable: await hasReference(db, practiceId, range.startDay),
    };
  });
}

/** Include saved, previously answered, linked and assessed practices without activating any. */
export function readReviewPractices(): Promise<ReviewPractice[]> {
  return withProtectedDatabase(async (db) => {
    const rows = await db.getAllAsync<{
      id: string;
      label: string | null;
      recorded_days: number;
      active: number;
      saved: number;
    }>(
      `WITH ids(id) AS (
        SELECT id FROM practice_selections
        UNION SELECT practice_id FROM note_blocks WHERE kind = 'answer'
        UNION SELECT practice_id FROM plan_versions WHERE practice_id IS NOT NULL
        UNION SELECT practice_id FROM plan_occurrence_overrides WHERE practice_id IS NOT NULL
        UNION SELECT practice_id FROM assessments
       )
       SELECT ids.id, (SELECT b.practice_label FROM note_blocks b
         WHERE b.kind = 'answer' AND b.practice_id = ids.id ORDER BY b.updated_ms DESC LIMIT 1) AS label,
         (SELECT count(DISTINCT n.day) FROM note_blocks b JOIN notes n ON n.id = b.note_id
           WHERE b.kind = 'answer' AND n.kind = 'journal' AND b.practice_id = ids.id) AS recorded_days,
         EXISTS (SELECT 1 FROM practice_periods p WHERE p.practice_id = ids.id AND p.end_ms IS NULL) AS active,
         EXISTS (SELECT 1 FROM practice_selections s WHERE s.id = ids.id) AS saved
       FROM ids ORDER BY ids.id`,
    );
    return rows.map((r) => ({
      id: r.id,
      label: getPractice(r.id)?.label ?? r.label ?? r.id,
      recordedDays: r.recorded_days,
      active: r.active === 1,
      saved: r.saved === 1 && r.active !== 1,
    }));
  });
}

/** Historical calendar weeks, plus exact saved impression windows. The cursor is exclusive. */
export function readReviewHistory(
  practiceId: string,
  beforeEndDay?: string,
  limit = 30,
): Promise<ReviewHistoryPage> {
  requirePracticeId(practiceId);
  if (beforeEndDay !== undefined) requirePlanDay(beforeEndDay);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
    throw new Error("Invalid history limit");
  const today = localClock(new Date()).day;
  const before = beforeEndDay ?? addPlanDays(today, 1);
  if (before <= "1900-01-07")
    return Promise.resolve({ ranges: [], nextBefore: null });
  return withProtectedDatabase(async (db) => {
    const sourceRanges = await db.getAllAsync<{
      start_day: string;
      end_day: string;
    }>(
      `WITH source_days(day) AS (
        SELECT n.day FROM note_blocks b JOIN notes n ON n.id = b.note_id
          WHERE b.kind = 'answer' AND n.kind = 'journal' AND b.practice_id = ?
        UNION
        SELECT o.due_day FROM plan_occurrences o
          JOIN plan_versions v ON v.id = o.version_id AND v.plan_id = o.plan_id
          LEFT JOIN plan_occurrence_overrides x ON x.occurrence_id = o.id
          WHERE CASE WHEN x.occurrence_id IS NULL THEN v.practice_id ELSE x.practice_id END = ?
            AND o.due_day IS NOT NULL
       ), week_ends AS (
        SELECT DISTINCT min(?, date(day, '+' || ((7 - CAST(strftime('%w', day) AS INTEGER)) % 7) || ' days')) AS end_day
        FROM source_days WHERE day <= ? AND day >= '1900-01-07'
       ), ranges AS (
        SELECT date(end_day, '-6 days') AS start_day, end_day FROM week_ends
        UNION
        SELECT start_day, end_day FROM assessments WHERE practice_id = ?
       )
       SELECT start_day, end_day FROM ranges WHERE end_day < ? AND end_day <= ?
       ORDER BY end_day DESC LIMIT ?`,
      practiceId,
      practiceId,
      today,
      today,
      practiceId,
      before,
      today,
      limit + 1,
    );
    const periods = await db.getAllAsync<{
      start_day: string;
      end_day: string | null;
      end_ms: number | null;
      end_offset: number | null;
    }>(
      "SELECT start_day, end_day, end_ms, end_offset FROM practice_periods WHERE practice_id = ? AND start_day < ?",
      practiceId,
      before,
    );
    const ranges = new Map<string, ReviewRange>();
    for (const row of sourceRanges)
      ranges.set(row.end_day, { startDay: row.start_day, endDay: row.end_day });
    for (const period of periods) {
      let last = period.end_day ?? today;
      if (
        period.end_ms !== null &&
        period.end_offset !== null &&
        (period.end_ms + period.end_offset * 60_000) % 86_400_000 === 0
      )
        last = addPlanDays(last, -1);
      if (last > today) last = today;
      const cutoff = addPlanDays(before, -1);
      if (last > cutoff) last = cutoff;
      if (last < period.start_day) continue;
      let sunday = addPlanDays(last, (7 - planWeekday(last)) % 7);
      for (
        let count = 0;
        count <= limit && sunday >= period.start_day && sunday >= "1900-01-07";
        sunday = addPlanDays(sunday, -7)
      ) {
        const end = sunday > today ? today : sunday;
        if (end < before && end >= period.start_day) {
          ranges.set(end, rangeEnding(end));
          count++;
        }
        if (sunday < "1900-01-14") break;
      }
    }
    const ordered = [...ranges.values()].sort((a, b) =>
      b.endDay.localeCompare(a.endDay),
    );
    const page = ordered.slice(0, limit);
    return {
      ranges: page,
      nextBefore: ordered.length > limit ? page[page.length - 1].endDay : null,
    };
  });
}

async function commandSignature(value: unknown): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    JSON.stringify(value),
  );
}

async function alreadyApplied(
  db: SQLiteDatabase,
  id: string,
  kind: "save" | "delete",
  fingerprint: string,
): Promise<boolean> {
  if (typeof id !== "string" || !id.length || id.length > 200)
    throw new Error("Invalid assessment intent");
  const row = await db.getFirstAsync<{ kind: string; fingerprint: string }>(
    "SELECT kind, fingerprint FROM applied_assessment_commands WHERE id = ?",
    id,
  );
  if (!row) return false;
  if (row.kind !== kind || row.fingerprint !== fingerprint)
    throw new Error("Assessment intent already used");
  return true;
}

async function nextRevision(
  db: SQLiteDatabase,
  practiceId: string,
  endDay: string,
): Promise<number> {
  await db.runAsync(
    `INSERT INTO assessment_revisions (practice_id, end_day, revision) VALUES (?, ?, 1)
     ON CONFLICT(practice_id, end_day) DO UPDATE SET revision = revision + 1`,
    practiceId,
    endDay,
  );
  const row = await db.getFirstAsync<{ revision: number }>(
    "SELECT revision FROM assessment_revisions WHERE practice_id = ? AND end_day = ?",
    practiceId,
    endDay,
  );
  if (!row) throw new Error("Assessment revision unavailable");
  return row.revision;
}

function validateRange(startDay: string, endDay: string): void {
  if (rangeEnding(endDay).startDay !== startDay)
    throw new Error("Invalid assessment range");
}

/** Store a voluntary impression independently of journal and plan facts. */
export async function saveWeekAssessment(
  draft: ReviewAssessmentDraft,
  intentId: string,
): Promise<void> {
  const { startDay, endDay, practiceId, mode, answerKey, expectedRevision } =
    draft;
  requirePracticeId(practiceId);
  validateRange(startDay, endDay);
  const option =
    mode === "standalone" || mode === "comparison"
      ? IMPRESSION_OPTIONS[mode].find((item) => item.key === answerKey)
      : undefined;
  if (
    !option ||
    (expectedRevision !== null &&
      (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1))
  )
    throw new Error("Invalid assessment");
  return withProtectedDatabase(async (db) => {
    const fingerprint = await commandSignature([
      startDay,
      endDay,
      practiceId,
      mode,
      answerKey,
      expectedRevision,
    ]);
    if (await alreadyApplied(db, intentId, "save", fingerprint)) return;
    await db.withTransactionAsync(async () => {
      const old = await assessmentFor(db, practiceId, endDay);
      if ((old?.revision ?? null) !== expectedRevision)
        throw new Error("Assessment changed. Reload before saving.");
      if (!old && endDay > localClock(new Date()).day)
        throw new Error("Invalid assessment range");
      if (!getPractice(practiceId) && !old) {
        const historical = await db.getFirstAsync<{ found: number }>(
          `SELECT 1 AS found FROM practice_selections WHERE id = ?
           UNION ALL SELECT 1 FROM note_blocks WHERE kind = 'answer' AND practice_id = ?
           UNION ALL SELECT 1 FROM plan_versions WHERE practice_id = ?
           UNION ALL SELECT 1 FROM plan_occurrence_overrides WHERE practice_id = ? LIMIT 1`,
          practiceId,
          practiceId,
          practiceId,
          practiceId,
        );
        if (!historical) throw new Error("Practice unavailable");
      }
      const preserve = old?.mode === mode;
      if (
        mode === "comparison" &&
        !preserve &&
        !(await hasReference(db, practiceId, startDay))
      )
        throw new Error("Reference week unavailable");
      const referenceStart =
        mode === "comparison"
          ? preserve
            ? old.referenceStartDay
            : addPlanDays(startDay, -7)
          : null;
      const referenceEnd =
        mode === "comparison"
          ? preserve
            ? old.referenceEndDay
            : addPlanDays(startDay, -1)
          : null;
      const question = preserve ? old.question : IMPRESSION_QUESTIONS[mode];
      const label =
        preserve && old.answerKey === answerKey
          ? old.answerLabel
          : option.label;
      const revision = await nextRevision(db, practiceId, endDay);
      await db.runAsync(
        `INSERT OR REPLACE INTO assessments
         (practice_id, start_day, end_day, mode, question, answer_key, answer_label,
          reference_start_day, reference_end_day, revision, saved_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        practiceId,
        startDay,
        endDay,
        mode,
        question,
        answerKey,
        label,
        referenceStart,
        referenceEnd,
        revision,
        Date.now(),
      );
      await db.runAsync(
        "INSERT INTO applied_assessment_commands (id, kind, fingerprint, committed_ms) VALUES (?, 'save', ?, ?)",
        intentId,
        fingerprint,
        Date.now(),
      );
    });
  });
}

export async function removeWeekAssessment(
  startDay: string,
  endDay: string,
  practiceId: string,
  expectedRevision: number,
  intentId: string,
): Promise<void> {
  requirePracticeId(practiceId);
  validateRange(startDay, endDay);
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1)
    throw new Error("Invalid assessment revision");
  return withProtectedDatabase(async (db) => {
    const fingerprint = await commandSignature([
      startDay,
      endDay,
      practiceId,
      expectedRevision,
    ]);
    if (await alreadyApplied(db, intentId, "delete", fingerprint)) return;
    await db.withTransactionAsync(async () => {
      const old = await assessmentFor(db, practiceId, endDay);
      if (old?.revision !== expectedRevision)
        throw new Error("Assessment changed. Reload before removing.");
      await nextRevision(db, practiceId, endDay);
      await db.runAsync(
        "DELETE FROM assessments WHERE practice_id = ? AND end_day = ?",
        practiceId,
        endDay,
      );
      await db.runAsync(
        "INSERT INTO applied_assessment_commands (id, kind, fingerprint, committed_ms) VALUES (?, 'delete', ?, ?)",
        intentId,
        fingerprint,
        Date.now(),
      );
    });
  });
}
