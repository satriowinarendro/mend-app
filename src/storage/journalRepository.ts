import * as Crypto from "expo-crypto";
import type { SQLiteDatabase } from "expo-sqlite";
import reflectionPrompts from "../../docs/content/REFLECTION_PROMPTS.json";
import journalTemplates from "../../docs/content/JOURNAL_TEMPLATES.json";
import { getPractice } from "../features/practices/catalog";
import { isCalendarDay, localClock } from "../features/today/rules";
import { noteSearchKey } from "../features/notes/search";
import type {
  CapacityCommand,
  CapacityDay,
  CapacityEvent,
  CapacityLevel,
  JournalAnswerSnapshot,
  JournalBlock,
  JournalCommand,
  JournalDay,
  JournalNeighbors,
  JournalPrompt,
} from "../features/journal/types";
import { withProtectedDatabase } from "./database";

interface NoteRow {
  id: string;
  day: string;
  zone: string;
  revision: number;
  archived_ms: number | null;
  last_writing_ms: number | null;
}

interface BlockRow {
  id: string;
  position: number;
  kind: JournalBlock["kind"];
  body: string | null;
  prompt_id: string | null;
  template_id: string | null;
  practice_id: string | null;
  practice_label: string | null;
  question_version: number | null;
  question: string | null;
  answer_key: string | null;
  answer_label: string | null;
  answered_ms: number | null;
  created_ms: number;
  updated_ms: number;
  revision: number;
}

interface CapacityRow {
  id: string;
  level: CapacityLevel;
  recorded_ms: number;
  zone: string;
  offset_minutes: number;
  revision: number;
}

export class JournalConflict extends Error {
  readonly current: JournalDay | null;

  constructor(current: JournalDay | null, message = "Journal changed") {
    super(message);
    this.name = "JournalConflict";
    this.current = current;
  }
}

function requireDay(day: string): void {
  if (typeof day !== "string" || !isCalendarDay(day))
    throw new Error("Invalid journal date");
}

function requireId(id: string): void {
  if (typeof id !== "string" || !id.length || id.length > 200)
    throw new Error("Invalid journal ID");
}

function requireZone(zone: string): void {
  if (typeof zone !== "string" || !zone.length || zone.length > 100)
    throw new Error("Invalid journal zone");
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
  } catch {
    throw new Error("Invalid journal zone");
  }
}

function requireRevision(revision: number): void {
  if (!Number.isSafeInteger(revision) || revision < 1)
    throw new Error("Invalid journal revision");
}

function requireText(text: string, limit = 1_000_000): void {
  if (typeof text !== "string" || text.length > limit)
    throw new Error("Invalid journal text");
}

function validatePrompt(prompt: JournalPrompt): void {
  if (!prompt || typeof prompt !== "object")
    throw new Error("Invalid journal prompt");
  requireId(prompt.id);
  requireText(prompt.text, 2000);
  const known = prompt.templateId
    ? journalTemplates.some(
        (template) =>
          template.id === prompt.templateId &&
          template.prompts.some(
            (text, index) =>
              text === prompt.text && prompt.id === `${template.id}.${index}`,
          ),
      )
    : (prompt.id === "journal.neutral" &&
        prompt.text === "What’s on my mind?") ||
      reflectionPrompts.some(
        (item) => item.id === prompt.id && item.text === prompt.text,
      );
  if (!known) throw new Error("Unknown journal prompt");
}

function validateAnswer(answer: JournalAnswerSnapshot): JournalAnswerSnapshot {
  if (!answer || typeof answer !== "object")
    throw new Error("Invalid journal answer");
  requireId(answer.practiceId);
  const practice = getPractice(answer.practiceId);
  if (!practice || practice.checkIn.version !== answer.questionVersion)
    throw new Error("Unknown journal question version");
  const option = practice.checkIn.options.find(
    (item) => item.key === answer.answerKey,
  );
  if (
    !option ||
    answer.question !== practice.checkIn.question ||
    (answer.answerLabel !== option.label &&
      !(
        option.key === "mixed" && answer.answerLabel === "It varied that day"
      )) ||
    (answer.practiceLabel !== undefined &&
      answer.practiceLabel !== practice.label)
  )
    throw new Error("Invalid journal answer");
  return { ...answer, practiceLabel: practice.label };
}

function toBlock(row: BlockRow): JournalBlock {
  const base = {
    id: row.id,
    position: row.position,
    revision: row.revision,
    createdAt: row.created_ms,
    updatedAt: row.updated_ms,
  };
  switch (row.kind) {
    case "text":
    case "marker":
      if (row.body === null) throw new Error("Invalid journal block");
      return { ...base, kind: row.kind, text: row.body };
    case "prompt":
      if (row.body === null || row.prompt_id === null)
        throw new Error("Invalid journal block");
      return {
        ...base,
        kind: "prompt",
        text: row.body,
        promptId: row.prompt_id,
        templateId: row.template_id,
      };
    case "answer":
      if (
        row.practice_id === null ||
        row.practice_label === null ||
        row.question_version === null ||
        row.question === null ||
        row.answer_key === null ||
        row.answer_label === null ||
        row.answered_ms === null
      )
        throw new Error("Invalid journal block");
      return {
        ...base,
        kind: "answer",
        answer: {
          practiceId: row.practice_id,
          practiceLabel: row.practice_label,
          questionVersion: row.question_version,
          question: row.question,
          answerKey: row.answer_key,
          answerLabel: row.answer_label,
        },
        answeredAt: row.answered_ms,
      };
  }
}

async function readNote(
  db: SQLiteDatabase,
  day: string,
): Promise<NoteRow | null> {
  return db.getFirstAsync<NoteRow>(
    "SELECT id, day, zone, revision, archived_ms, last_writing_ms FROM notes WHERE kind = 'journal' AND day = ?",
    day,
  );
}

async function readDay(
  db: SQLiteDatabase,
  day: string,
): Promise<JournalDay | null> {
  const note = await readNote(db, day);
  if (!note) return null;
  const blocks = await db.getAllAsync<BlockRow>(
    "SELECT * FROM note_blocks WHERE note_id = ? ORDER BY position, id",
    note.id,
  );
  return {
    id: note.id,
    day: note.day,
    zone: note.zone,
    revision: note.revision,
    archived: note.archived_ms !== null,
    lastWritingAt: note.last_writing_ms,
    blocks: blocks.map(toBlock),
    capacityEvents: await readCapacity(db, day),
  };
}

async function readCapacity(
  db: SQLiteDatabase,
  day: string,
): Promise<CapacityEvent[]> {
  const capacity = await db.getAllAsync<CapacityRow>(
    `SELECT c.id, c.level, c.recorded_ms, c.zone, c.offset_minutes, c.revision
     FROM capacity_events c JOIN notes n ON n.id = c.note_id
     WHERE n.kind = 'journal' AND n.day = ? ORDER BY c.recorded_ms, c.id`,
    day,
  );
  return capacity.map((event) => ({
    id: event.id,
    level: event.level,
    recordedAt: event.recorded_ms,
    day,
    zone: event.zone,
    offsetMinutes: event.offset_minutes,
    revision: event.revision,
  }));
}

export function readCapacityEvents(day: string): Promise<CapacityEvent[]> {
  requireDay(day);
  return withProtectedDatabase((db) => readCapacity(db, day));
}

async function conflict(
  db: SQLiteDatabase,
  day: string,
  message?: string,
): Promise<never> {
  throw new JournalConflict(await readDay(db, day), message);
}

async function ensureNote(
  db: SQLiteDatabase,
  command: Pick<JournalCommand, "day" | "zone">,
  now: number,
): Promise<NoteRow> {
  const existing = await readNote(db, command.day);
  if (existing) return existing;
  const id = Crypto.randomUUID();
  await db.runAsync(
    `INSERT INTO notes (id, kind, day, zone, creation_order, created_ms, updated_ms, revision)
     SELECT ?, 'journal', ?, ?, COALESCE(MAX(creation_order), -1) + 1, ?, ?, 1 FROM notes`,
    id,
    command.day,
    command.zone,
    now,
    now,
  );
  const note = await readNote(db, command.day);
  if (!note) throw new Error("Journal unavailable");
  return note;
}

async function touch(
  db: SQLiteDatabase,
  note: NoteRow,
  now: number,
  writing: boolean,
): Promise<void> {
  await db.runAsync(
    `UPDATE notes SET revision = revision + 1, updated_ms = ?,
       last_writing_ms = CASE WHEN ? = 1 THEN ? ELSE last_writing_ms END WHERE id = ?`,
    now,
    writing ? 1 : 0,
    now,
    note.id,
  );
}

async function blockById(
  db: SQLiteDatabase,
  noteId: string,
  id: string,
): Promise<BlockRow | null> {
  return db.getFirstAsync<BlockRow>(
    "SELECT * FROM note_blocks WHERE note_id = ? AND id = ?",
    noteId,
    id,
  );
}

async function claimBlockId(db: SQLiteDatabase, id: string): Promise<void> {
  requireId(id);
  const prior = await db.getFirstAsync<{ id: string }>(
    "SELECT id FROM journal_block_ids WHERE id = ?",
    id,
  );
  if (prior) throw new Error("Journal block ID already used");
  await db.runAsync("INSERT INTO journal_block_ids (id) VALUES (?)", id);
}

async function insertionPosition(
  db: SQLiteDatabase,
  noteId: string,
  day: string,
  afterBlockId?: string,
): Promise<number> {
  const max =
    (
      await db.getFirstAsync<{ max_position: number | null }>(
        "SELECT MAX(position) AS max_position FROM note_blocks WHERE note_id = ?",
        noteId,
      )
    )?.max_position ?? -1;
  if (afterBlockId === undefined) return max + 1;
  requireId(afterBlockId);
  const anchor = await blockById(db, noteId, afterBlockId);
  if (!anchor) return conflict(db, day);
  const shift = max + 2;
  await db.runAsync(
    "UPDATE note_blocks SET position = position + ? WHERE note_id = ? AND position > ?",
    shift,
    noteId,
    anchor.position,
  );
  await db.runAsync(
    "UPDATE note_blocks SET position = position - ? + 1 WHERE note_id = ? AND position > ?",
    shift,
    noteId,
    max,
  );
  return anchor.position + 1;
}

async function insertBody(
  db: SQLiteDatabase,
  note: NoteRow,
  id: string,
  kind: "text" | "prompt" | "marker",
  text: string,
  now: number,
  prompt?: JournalPrompt,
  afterBlockId?: string,
): Promise<void> {
  await claimBlockId(db, id);
  const position = await insertionPosition(db, note.id, note.day, afterBlockId);
  await db.runAsync(
    `INSERT INTO note_blocks
     (id, note_id, position, kind, body, prompt_id, template_id, created_ms, updated_ms, revision, search_text)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    id,
    note.id,
    position,
    kind,
    text,
    prompt?.id ?? null,
    prompt?.templateId ?? null,
    now,
    now,
    noteSearchKey(text),
  );
}

async function answerByPractice(
  db: SQLiteDatabase,
  noteId: string,
  practiceId: string,
): Promise<BlockRow | null> {
  return db.getFirstAsync<BlockRow>(
    "SELECT * FROM note_blocks WHERE note_id = ? AND kind = 'answer' AND practice_id = ?",
    noteId,
    practiceId,
  );
}

async function execute(
  db: SQLiteDatabase,
  command: JournalCommand,
): Promise<void> {
  const now = Date.now();
  let note = await readNote(db, command.day);
  if (note && note.archived_ms !== null && command.type !== "restore")
    return conflict(db, command.day, "Journal is archived");

  switch (command.type) {
    case "appendText": {
      requireId(command.blockId);
      requireText(command.text);
      if (command.marker) {
        requireId(command.marker.id);
        requireText(command.marker.text, 200);
        if (
          !command.marker.text.trim() ||
          command.marker.id === command.blockId
        )
          throw new Error("Invalid journal marker");
      }
      if (!command.text.trim()) return;
      note ??= await ensureNote(db, command, now);
      if (command.marker) {
        await insertBody(
          db,
          note,
          command.marker.id,
          "marker",
          command.marker.text,
          now,
          undefined,
          command.afterBlockId,
        );
      }
      await insertBody(
        db,
        note,
        command.blockId,
        "text",
        command.text,
        now,
        undefined,
        command.marker?.id ?? command.afterBlockId,
      );
      await touch(db, note, now, true);
      return;
    }
    case "appendPrompt": {
      requireId(command.blockId);
      validatePrompt(command.prompt);
      note ??= await ensureNote(db, command, now);
      await insertBody(
        db,
        note,
        command.blockId,
        "prompt",
        command.prompt.text,
        now,
        command.prompt,
      );
      await touch(db, note, now, false);
      return;
    }
    case "appendTemplate": {
      if (
        !Array.isArray(command.blocks) ||
        command.blocks.length < 1 ||
        command.blocks.length > 4
      )
        throw new Error("Invalid journal template");
      const templateId = command.blocks[0]?.prompt?.templateId;
      const template = journalTemplates.find((item) => item.id === templateId);
      if (!template) throw new Error("Invalid journal template");
      const ids = new Set<string>();
      let previousIndex = -1;
      for (const item of command.blocks) {
        requireId(item.blockId);
        validatePrompt(item.prompt);
        const index = template.prompts.findIndex(
          (text, i) =>
            item.prompt.id === `${template.id}.${i}` &&
            text === item.prompt.text,
        );
        if (
          ids.has(item.blockId) ||
          item.prompt.templateId !== templateId ||
          index <= previousIndex
        )
          throw new Error("Invalid journal template");
        previousIndex = index;
        ids.add(item.blockId);
      }
      note ??= await ensureNote(db, command, now);
      for (const item of command.blocks)
        await insertBody(
          db,
          note,
          item.blockId,
          "prompt",
          item.prompt.text,
          now,
          item.prompt,
        );
      await touch(db, note, now, false);
      return;
    }
    case "updateText":
    case "updatePrompt":
    case "updateMarker":
    case "removeBlock": {
      requireId(command.blockId);
      requireRevision(command.expectedRevision);
      const block = note && (await blockById(db, note.id, command.blockId));
      const kind =
        command.type === "updateText"
          ? "text"
          : command.type === "updatePrompt"
            ? "prompt"
            : command.type === "updateMarker"
              ? "marker"
              : null;
      if (
        !note ||
        !block ||
        block.revision !== command.expectedRevision ||
        (kind !== null && block.kind !== kind) ||
        (command.type === "removeBlock" && block.kind === "answer")
      )
        return conflict(db, command.day);
      if (command.type === "removeBlock") {
        await db.runAsync("DELETE FROM note_blocks WHERE id = ?", block.id);
        await touch(db, note, now, block.kind === "text");
      } else {
        requireText(
          command.text,
          command.type === "updateText" ? 1_000_000 : 2000,
        );
        const text = command.text.trim() ? command.text : "";
        if (block.body === text) return;
        await db.runAsync(
          "UPDATE note_blocks SET body = ?, search_text = ?, updated_ms = ?, revision = revision + 1 WHERE id = ?",
          text,
          noteSearchKey(text),
          now,
          block.id,
        );
        await touch(db, note, now, block.kind === "text");
      }
      return;
    }
    case "setAnswer": {
      requireId(command.blockId);
      if (command.expectedRevision !== null)
        requireRevision(command.expectedRevision);
      const answer = validateAnswer(command.answer);
      const block =
        note && (await answerByPractice(db, note.id, answer.practiceId));
      if (
        (block?.revision ?? null) !== command.expectedRevision ||
        (block !== null && block.id !== command.blockId)
      )
        return conflict(db, command.day);
      note ??= await ensureNote(db, command, now);
      if (block) {
        if (
          block.practice_label === answer.practiceLabel &&
          block.question_version === answer.questionVersion &&
          block.question === answer.question &&
          block.answer_key === answer.answerKey &&
          block.answer_label === answer.answerLabel
        )
          return;
        await db.runAsync(
          `UPDATE note_blocks SET practice_label = ?, question_version = ?, question = ?,
           answer_key = ?, answer_label = ?, answered_ms = ?, updated_ms = ?, revision = revision + 1
           WHERE id = ?`,
          answer.practiceLabel!,
          answer.questionVersion,
          answer.question,
          answer.answerKey,
          answer.answerLabel,
          now,
          now,
          block.id,
        );
      } else {
        await claimBlockId(db, command.blockId);
        const position = await insertionPosition(db, note.id, note.day);
        await db.runAsync(
          `INSERT INTO note_blocks
           (id, note_id, position, kind, practice_id, practice_label, question_version, question,
            answer_key, answer_label, answered_ms, created_ms, updated_ms, revision)
           VALUES (?, ?, ?, 'answer', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          command.blockId,
          note.id,
          position,
          answer.practiceId,
          answer.practiceLabel!,
          answer.questionVersion,
          answer.question,
          answer.answerKey,
          answer.answerLabel,
          now,
          now,
          now,
        );
      }
      await touch(db, note, now, false);
      return;
    }
    case "removeAnswer": {
      requireId(command.practiceId);
      requireId(command.blockId);
      requireRevision(command.expectedRevision);
      const block =
        note && (await answerByPractice(db, note.id, command.practiceId));
      if (
        !note ||
        !block ||
        block.id !== command.blockId ||
        block.revision !== command.expectedRevision
      )
        return conflict(db, command.day);
      await db.runAsync("DELETE FROM note_blocks WHERE id = ?", block.id);
      await touch(db, note, now, false);
      return;
    }
    case "archive":
    case "restore": {
      requireRevision(command.expectedRevision);
      if (!note || note.revision !== command.expectedRevision)
        return conflict(db, command.day);
      const archived = command.type === "archive";
      if ((note.archived_ms !== null) === archived) return;
      await db.runAsync(
        `UPDATE notes SET archived_ms = ?, show_on_today = 0, updated_ms = ?,
          revision = revision + 1 WHERE id = ?`,
        archived ? now : null,
        now,
        note.id,
      );
      return;
    }
    default: {
      const exhaustive: never = command;
      throw new Error(`Unknown journal command: ${typeof exhaustive}`);
    }
  }
}

// Canonicalize object keys so a reconstructed retry has the same signature.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return (
      "{" +
      Object.keys(record)
        .filter((key) => record[key] !== undefined)
        .sort()
        .map((key) => JSON.stringify(key) + ":" + canonical(record[key]))
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(value) ?? "null";
}

const CAPACITY_LEVELS: readonly CapacityLevel[] = [
  "plenty",
  "enough",
  "low",
  "drained",
];

function requireLevel(level: CapacityLevel): void {
  if (!CAPACITY_LEVELS.includes(level))
    throw new Error("Invalid capacity level");
}

// A captured tap can be queued or retried across midnight or travel. The
// authorization is tied to the exact in-memory intent and never persisted.
const capturedLogs = new WeakMap<object, string>();

function validCurrentLog(
  command: Extract<CapacityCommand, { type: "log" }>,
  now: Date,
): boolean {
  if (!Number.isSafeInteger(command.recordedAt)) return false;
  const instant = new Date(command.recordedAt);
  if (Number.isNaN(instant.getTime())) return false;
  const captured = localClock(instant);
  const current = localClock(now);
  return (
    command.recordedAt === now.getTime() &&
    command.day === current.day &&
    command.zone === current.zone &&
    command.day === captured.day &&
    command.zone === captured.zone &&
    command.offsetMinutes === captured.offsetMinutes
  );
}

export function captureCapacityLog(
  id: string,
  level: CapacityLevel,
): Extract<CapacityCommand, { type: "log" }> {
  requireId(id);
  requireLevel(level);
  const now = new Date();
  const clock = localClock(now);
  const command = {
    id,
    type: "log" as const,
    level,
    day: clock.day,
    zone: clock.zone,
    offsetMinutes: clock.offsetMinutes,
    recordedAt: now.getTime(),
  };
  capturedLogs.set(command, canonical(command));
  return command;
}

async function executeCapacity(
  db: SQLiteDatabase,
  command: CapacityCommand,
  authorizedLog: boolean,
): Promise<void> {
  const now = Date.now();
  let note = await readNote(db, command.day);
  if (note && note.archived_ms !== null)
    throw new JournalConflict(null, "Journal is archived");
  if (command.type === "log") {
    requireLevel(command.level);
    if (!authorizedLog) throw new Error("Capacity can only be logged today");
    note ??= await ensureNote(db, command, now);
    await db.runAsync(
      `INSERT INTO capacity_events
       (id, note_id, level, recorded_ms, zone, offset_minutes, created_ms, updated_ms, revision)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      command.id,
      note.id,
      command.level,
      command.recordedAt,
      command.zone,
      command.offsetMinutes,
      now,
      now,
    );
    await touch(db, note, now, false);
    return;
  }
  if (command.type !== "correct" && command.type !== "remove")
    throw new Error("Invalid capacity command");
  requireId(command.eventId);
  requireRevision(command.expectedRevision);
  if (command.type === "correct") requireLevel(command.level);
  const event = note
    ? await db.getFirstAsync<CapacityRow>(
        "SELECT * FROM capacity_events WHERE note_id = ? AND id = ?",
        note.id,
        command.eventId,
      )
    : null;
  if (!note || !event || event.revision !== command.expectedRevision)
    throw new JournalConflict(null);
  if (command.type === "remove") {
    await db.runAsync("DELETE FROM capacity_events WHERE id = ?", event.id);
  } else {
    if (event.level === command.level) return;
    await db.runAsync(
      "UPDATE capacity_events SET level = ?, updated_ms = ?, revision = revision + 1 WHERE id = ?",
      command.level,
      now,
      event.id,
    );
  }
  await touch(db, note, now, false);
}

/** Capture the command before queueing. Invoke only on the protected database queue. */
export function prepareCapacityCommand(
  input: CapacityCommand,
): (db: SQLiteDatabase) => Promise<CapacityDay> {
  const command = JSON.parse(JSON.stringify(input)) as CapacityCommand;
  requireId(command.id);
  requireDay(command.day);
  requireZone(command.zone);
  const signatureText = canonical(command);
  let authorizedLog = false;
  if (command.type === "log") {
    const priorCapture = capturedLogs.get(input);
    authorizedLog =
      priorCapture === undefined
        ? validCurrentLog(command, new Date())
        : priorCapture === signatureText;
    if (authorizedLog && priorCapture === undefined)
      capturedLogs.set(input, signatureText);
  }
  return async (db) => {
    const fingerprint = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      signatureText,
    );
    let result: CapacityDay | undefined;
    await db.withTransactionAsync(async () => {
      const prior = await db.getFirstAsync<{
        day: string;
        fingerprint: string;
      }>(
        "SELECT day, fingerprint FROM applied_journal_commands WHERE id = ?",
        command.id,
      );
      if (prior) {
        if (prior.day !== command.day || prior.fingerprint !== fingerprint)
          throw new Error("Journal intent already used");
      } else {
        await executeCapacity(db, command, authorizedLog);
        await db.runAsync(
          "INSERT INTO applied_journal_commands (id, day, fingerprint, committed_ms) VALUES (?, ?, ?, ?)",
          command.id,
          command.day,
          fingerprint,
          Date.now(),
        );
      }
      result = {
        day: command.day,
        capacityEvents: await readCapacity(db, command.day),
      };
    });
    if (!result) throw new Error("Capacity unavailable");
    return result;
  };
}

export function applyCapacityCommand(
  input: CapacityCommand,
): Promise<CapacityDay> {
  return withProtectedDatabase(prepareCapacityCommand(input));
}

export function applyJournalCommand(
  input: JournalCommand,
): Promise<JournalDay | null> {
  // Capture the intent before queueing so a caller cannot mutate a pending write.
  const command = JSON.parse(JSON.stringify(input)) as JournalCommand;
  requireId(command.id);
  requireDay(command.day);
  requireZone(command.zone);
  return withProtectedDatabase(async (db) => {
    const signature = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      canonical(command),
    );
    let result: JournalDay | null = null;
    await db.withTransactionAsync(async () => {
      const prior = await db.getFirstAsync<{
        day: string;
        fingerprint: string;
      }>(
        "SELECT day, fingerprint FROM applied_journal_commands WHERE id = ?",
        command.id,
      );
      if (prior) {
        if (prior.day !== command.day || prior.fingerprint !== signature)
          throw new Error("Journal intent already used");
      } else {
        await execute(db, command);
        await db.runAsync(
          "INSERT INTO applied_journal_commands (id, day, fingerprint, committed_ms) VALUES (?, ?, ?, ?)",
          command.id,
          command.day,
          signature,
          Date.now(),
        );
      }
      result = await readDay(db, command.day);
    });
    return result;
  });
}

export function readJournal(day: string): Promise<JournalDay | null> {
  requireDay(day);
  return withProtectedDatabase((db) => readDay(db, day));
}

// Empty text and marker-only shells do not appear in history.
const HAS_CONTENT = `(EXISTS (
  SELECT 1 FROM note_blocks b WHERE b.note_id = n.id AND
    (b.kind = 'answer' OR (b.kind IN ('text', 'prompt') AND length(trim(b.body, char(9)||char(10)||char(13)||' ')) > 0))
) OR EXISTS (
  SELECT 1 FROM capacity_events c WHERE c.note_id = n.id
))`;

export function listJournalSummaries(options?: {
  includeArchived?: boolean;
}): Promise<{ day: string; archived: boolean }[]> {
  return withProtectedDatabase(async (db) => {
    const rows = await db.getAllAsync<{
      day: string;
      archived_ms: number | null;
    }>(
      `SELECT n.day, n.archived_ms FROM notes n WHERE n.kind = 'journal' ${options?.includeArchived ? "" : "AND n.archived_ms IS NULL"}
       AND ${HAS_CONTENT} ORDER BY n.day DESC, n.id DESC`,
    );
    return rows.map((row) => ({
      day: row.day,
      archived: row.archived_ms !== null,
    }));
  });
}

export function listJournalDays(options?: {
  includeArchived?: boolean;
}): Promise<string[]> {
  return listJournalSummaries(options).then((rows) =>
    rows.map((row) => row.day),
  );
}

export function journalNeighbors(day: string): Promise<JournalNeighbors> {
  requireDay(day);
  return withProtectedDatabase(async (db) => {
    const previous = await db.getFirstAsync<{ day: string }>(
      `SELECT n.day FROM notes n WHERE n.kind = 'journal' AND n.archived_ms IS NULL
       AND n.day < ? AND ${HAS_CONTENT} ORDER BY n.day DESC, n.id DESC LIMIT 1`,
      day,
    );
    const next = await db.getFirstAsync<{ day: string }>(
      `SELECT n.day FROM notes n WHERE n.kind = 'journal' AND n.archived_ms IS NULL
       AND n.day > ? AND ${HAS_CONTENT} ORDER BY n.day ASC, n.id ASC LIMIT 1`,
      day,
    );
    return { previous: previous?.day ?? null, next: next?.day ?? null };
  });
}

export function reserveJournalOffer(
  day: string,
  promptId: string,
  version: number,
): Promise<boolean> {
  requireDay(day);
  requireId(promptId);
  if (version !== 1) throw new Error("Invalid prompt version");
  if (
    !reflectionPrompts.some(
      (item) => item.id === promptId && item.selection === "default_eligible",
    )
  )
    throw new Error("Unknown journal prompt");
  return withProtectedDatabase(async (db) => {
    if (day !== localClock(new Date()).day) return false;
    const result = await db.runAsync(
      "INSERT OR IGNORE INTO daily_offers (day, prompt_id, version, reserved_ms) VALUES (?, ?, ?, ?)",
      day,
      promptId,
      version,
      Date.now(),
    );
    return result.changes === 1;
  });
}
