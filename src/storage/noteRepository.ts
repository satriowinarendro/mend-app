import * as Crypto from "expo-crypto";
import type { SQLiteDatabase } from "expo-sqlite";
import type {
  NoteCommand,
  NoteCursor,
  NoteDetail,
  NoteDraft,
  NoteListQuery,
  NotePage,
  NotePlanLink,
  NotePreview,
  PlanNoteLink,
} from "../features/notes/types";
import { noteSearchKey, noteTagKey } from "../features/notes/search";
import { isCalendarDay } from "../features/today/rules";
import { withProtectedDatabase } from "./database";
import {
  linkNotePlanInTransaction,
  NOTE_HAS_CONTENT,
  PLAN_IS_LINKABLE,
  requireNoteId,
} from "./noteLinks";

interface PreviewRow {
  id: string;
  kind: "ordinary" | "journal";
  day: string;
  zone: string;
  title: string | null;
  category: string | null;
  pinned_ms: number | null;
  show_on_today: number;
  archived_ms: number | null;
  revision: number;
  linked: number;
  excerpt: string | null;
}

const PREVIEW_COLUMNS =
  "n.id, n.kind, n.day, n.zone, n.title, n.category, n.pinned_ms, " +
  "n.show_on_today, n.archived_ms, n.revision, " +
  "EXISTS (SELECT 1 FROM note_plan_links l WHERE l.note_id = n.id) AS linked";

// Only writing is included. Answer labels, questions and capacity values are
// never selected for a preview or searched as private writing.
const EXCERPT =
  "(SELECT substr(b.body, " +
  "CASE WHEN ? <> '' AND instr(COALESCE(b.search_text, lower(b.body)), ?) > 0 " +
  "THEN max(1, instr(COALESCE(b.search_text, lower(b.body)), ?) - 30) ELSE 1 END, 200) " +
  "FROM note_blocks b WHERE b.note_id = n.id AND b.kind IN ('text', 'prompt', 'marker') " +
  "AND length(trim(b.body, char(9)||char(10)||char(13)||' ')) > 0 " +
  "ORDER BY CASE WHEN ? <> '' AND instr(COALESCE(b.search_text, lower(b.body)), ?) > 0 " +
  "THEN 0 ELSE 1 END, b.position, b.id LIMIT 1) AS excerpt";

function previewParams(search: string): string[] {
  return [search, search, search, search, search];
}

function requireDay(day: string): void {
  if (typeof day !== "string" || !isCalendarDay(day))
    throw new Error("Invalid note date");
}

function requireZone(zone: string): void {
  if (typeof zone !== "string" || !zone.length || zone.length > 100)
    throw new Error("Invalid note zone");
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
  } catch {
    throw new Error("Invalid note zone");
  }
}

function requireRevision(revision: number): void {
  if (!Number.isSafeInteger(revision) || revision < 1)
    throw new Error("Invalid note revision");
}

function compactExcerpt(value: string | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
}

async function previews(
  db: SQLiteDatabase,
  rows: PreviewRow[],
): Promise<NotePreview[]> {
  if (!rows.length) return [];
  const tags = await db.getAllAsync<{ note_id: string; label: string }>(
    "SELECT note_id, label FROM note_tags WHERE note_id IN (" +
      rows.map(() => "?").join(",") +
      ") ORDER BY tag_key",
    ...rows.map((row) => row.id),
  );
  const byNote = new Map<string, string[]>();
  for (const tag of tags) {
    const labels = byNote.get(tag.note_id) ?? [];
    labels.push(tag.label);
    byNote.set(tag.note_id, labels);
  }
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    day: row.day,
    title: row.title,
    category: row.category,
    tags: byNote.get(row.id) ?? [],
    excerpt: compactExcerpt(row.excerpt),
    pinned: row.pinned_ms !== null,
    showOnToday: row.show_on_today === 1,
    archived: row.archived_ms !== null,
    linked: row.linked === 1,
    revision: row.revision,
  }));
}

async function previewById(
  db: SQLiteDatabase,
  id: string,
): Promise<PreviewRow | null> {
  return db.getFirstAsync<PreviewRow>(
    "SELECT " +
      PREVIEW_COLUMNS +
      ", " +
      EXCERPT +
      " FROM notes n WHERE n.id = ?",
    ...previewParams(""),
    id,
  );
}

async function detail(
  db: SQLiteDatabase,
  id: string,
): Promise<NoteDetail | null> {
  const row = await previewById(db, id);
  if (!row) return null;
  const [summary] = await previews(db, [row]);
  const blocks = await db.getAllAsync<{ body: string }>(
    "SELECT body FROM note_blocks WHERE note_id = ? AND kind IN ('text', 'prompt', 'marker') ORDER BY position, id",
    id,
  );
  return {
    ...summary,
    zone: row.zone,
    body: blocks.map((block) => block.body).join("\n\n"),
  };
}

export class NoteConflict extends Error {
  readonly current: NoteDetail | null;
  constructor(current: NoteDetail | null, message = "Note changed") {
    super(message);
    this.name = "NoteConflict";
    this.current = current;
  }
}

export function readNoteDetail(id: string): Promise<NoteDetail | null> {
  requireNoteId(id);
  return withProtectedDatabase((db) => detail(db, id));
}

// The plan editor needs only the source's availability. Creation checks it again
// in the transaction before inserting the link.
export function isPlanSourceNote(id: string): Promise<boolean> {
  requireNoteId(id);
  return withProtectedDatabase(async (db) => {
    const row = await db.getFirstAsync<{ available: number }>(
      "SELECT 1 AS available FROM notes WHERE id = ? AND kind = 'ordinary' AND archived_ms IS NULL",
      id,
    );
    return row?.available === 1;
  });
}

function checkedCursor(cursor: NoteCursor): void {
  requireDay(cursor.day);
  requireNoteId(cursor.id);
}

interface FilterSql {
  where: string;
  params: (string | number)[];
  search: string;
  showPins: boolean;
}

function filterSql(query: NoteListQuery): FilterSql {
  const filter = query.filter ?? "all";
  if (!["all", "journal", "pinned", "linked", "archive"].includes(filter))
    throw new Error("Invalid note filter");
  if (
    query.search !== undefined &&
    (typeof query.search !== "string" || query.search.length > 200)
  )
    throw new Error("Invalid note search");
  if (
    query.tag !== undefined &&
    (typeof query.tag !== "string" || query.tag.length > 80)
  )
    throw new Error("Invalid note tag");
  if (query.from !== undefined) requireDay(query.from);
  if (query.through !== undefined) requireDay(query.through);
  if (query.from && query.through && query.from > query.through)
    throw new Error("Invalid note date range");
  if (query.cursor) checkedCursor(query.cursor);
  const search = noteSearchKey((query.search ?? "").trim());
  const tag = noteTagKey(query.tag ?? "");
  const clauses = [
    filter === "archive"
      ? "n.archived_ms IS NOT NULL"
      : "n.archived_ms IS NULL",
    "(n.kind = 'ordinary' OR " + NOTE_HAS_CONTENT + ")",
  ];
  const params: (string | number)[] = [];
  if (filter === "journal") clauses.push("n.kind = 'journal'");
  if (filter === "pinned")
    clauses.push("n.kind = 'ordinary' AND n.pinned_ms IS NOT NULL");
  if (filter === "linked")
    clauses.push(
      "EXISTS (SELECT 1 FROM note_plan_links l WHERE l.note_id = n.id)",
    );
  if (query.from) {
    clauses.push("n.day >= ?");
    params.push(query.from);
  }
  if (query.through) {
    clauses.push("n.day <= ?");
    params.push(query.through);
  }
  if (tag) {
    clauses.push(
      "EXISTS (SELECT 1 FROM note_tags t WHERE t.note_id = n.id AND t.tag_key = ?)",
    );
    params.push(tag);
  }
  if (search) {
    clauses.push(
      "(instr(COALESCE(n.search_title, lower(n.title), ''), ?) > 0 " +
        "OR instr(COALESCE(n.search_category, lower(n.category), ''), ?) > 0 " +
        "OR EXISTS (SELECT 1 FROM note_tags t WHERE t.note_id = n.id AND instr(t.tag_key, ?) > 0) " +
        "OR EXISTS (SELECT 1 FROM note_blocks b WHERE b.note_id = n.id " +
        "AND b.kind IN ('text', 'prompt', 'marker') AND instr(COALESCE(b.search_text, lower(b.body)), ?) > 0))",
    );
    params.push(search, search, search, search);
  }
  return {
    where: clauses.join(" AND "),
    params,
    search,
    showPins:
      filter === "all" && !search && !tag && !query.from && !query.through,
  };
}

export function listNotes(query: NoteListQuery = {}): Promise<NotePage> {
  // Capture values before queueing so a mutable UI object cannot change a read.
  const input: NoteListQuery = {
    ...query,
    cursor: query.cursor && { ...query.cursor },
  };
  const filter = filterSql(input);
  const limit = input.limit ?? 30;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
    throw new Error("Invalid note page size");
  return withProtectedDatabase(async (db) => {
    const { where, params, search, showPins } = filter;
    const count = await db.getFirstAsync<{ total: number }>(
      "SELECT count(*) AS total FROM notes n WHERE " + where,
      ...params,
    );
    const pinCount = showPins
      ? ((
          await db.getFirstAsync<{ count: number }>(
            "SELECT count(*) AS count FROM notes n WHERE " +
              where +
              " AND n.kind = 'ordinary' AND n.pinned_ms IS NOT NULL",
            ...params,
          )
        )?.count ?? 0)
      : 0;
    const pinRows = showPins
      ? await db.getAllAsync<PreviewRow>(
          "SELECT " +
            PREVIEW_COLUMNS +
            ", " +
            EXCERPT +
            " FROM notes n WHERE " +
            where +
            " AND n.kind = 'ordinary' AND n.pinned_ms IS NOT NULL " +
            "ORDER BY n.pinned_ms DESC, n.day DESC, n.id DESC LIMIT 3",
          ...previewParams(search),
          ...params,
        )
      : [];
    // Pins are excluded from every page, including after a cursor.
    const restWhere =
      where +
      (pinRows.length
        ? " AND n.id NOT IN (" + pinRows.map(() => "?").join(",") + ")"
        : "");
    const restParams = [...params, ...pinRows.map((row) => row.id)];
    const months = await db.getAllAsync<{ month: string; count: number }>(
      "SELECT substr(n.day, 1, 7) AS month, count(*) AS count FROM notes n WHERE " +
        restWhere +
        " GROUP BY substr(n.day, 1, 7)",
      ...restParams,
    );
    const cursorWhere = input.cursor
      ? " AND (n.day < ? OR (n.day = ? AND n.id < ?))"
      : "";
    const cursorParams = input.cursor
      ? [input.cursor.day, input.cursor.day, input.cursor.id]
      : [];
    const rows = await db.getAllAsync<PreviewRow>(
      "SELECT " +
        PREVIEW_COLUMNS +
        ", " +
        EXCERPT +
        " FROM notes n WHERE " +
        restWhere +
        cursorWhere +
        " ORDER BY n.day DESC, n.id DESC LIMIT ?",
      ...previewParams(search),
      ...restParams,
      ...cursorParams,
      limit + 1,
    );
    const hasMore = rows.length > limit;
    const visible = rows.slice(0, limit);
    const last = visible[visible.length - 1];
    const all = await previews(db, [...pinRows, ...visible]);
    return {
      pins: all.slice(0, pinRows.length),
      items: all.slice(pinRows.length),
      nextCursor: hasMore && last ? { day: last.day, id: last.id } : null,
      total: count?.total ?? 0,
      pinCount,
      monthCounts: Object.fromEntries(months.map((m) => [m.month, m.count])),
    };
  });
}

export function listNoteTags(): Promise<string[]> {
  return withProtectedDatabase(async (db) => {
    const rows = await db.getAllAsync<{ label: string }>(
      "SELECT min(t.label) AS label FROM note_tags t JOIN notes n ON n.id = t.note_id " +
        "WHERE n.archived_ms IS NULL GROUP BY t.tag_key ORDER BY t.tag_key",
    );
    return rows.map((row) => row.label);
  });
}

export function readTodayNotes(): Promise<NotePreview[]> {
  return withProtectedDatabase(async (db) => {
    const rows = await db.getAllAsync<PreviewRow>(
      "SELECT " +
        PREVIEW_COLUMNS +
        ", " +
        EXCERPT +
        " FROM notes n " +
        "WHERE n.kind = 'ordinary' AND n.archived_ms IS NULL AND n.pinned_ms IS NOT NULL " +
        "AND n.show_on_today = 1 ORDER BY n.pinned_ms DESC, n.day DESC, n.id DESC LIMIT 3",
      ...previewParams(""),
    );
    return previews(db, rows);
  });
}

export function readPlanNotes(planId: string): Promise<PlanNoteLink[]> {
  requireNoteId(planId);
  return withProtectedDatabase((db) =>
    db.getAllAsync<PlanNoteLink>(
      "SELECT n.id, n.kind, n.day, n.revision FROM notes n " +
        "JOIN note_plan_links l ON l.note_id = n.id WHERE l.plan_id = ? " +
        "AND n.archived_ms IS NULL AND (n.kind = 'ordinary' OR " +
        NOTE_HAS_CONTENT +
        ") " +
        "ORDER BY n.day DESC, n.id DESC",
      planId,
    ),
  );
}

export function listNotePlans(noteId: string): Promise<NotePlanLink[]> {
  requireNoteId(noteId);
  return withProtectedDatabase((db) => planLinks(db, noteId, false));
}

export function listLinkablePlans(noteId: string): Promise<NotePlanLink[]> {
  requireNoteId(noteId);
  return withProtectedDatabase((db) => planLinks(db, noteId, true));
}

async function planLinks(
  db: SQLiteDatabase,
  noteId: string,
  available: boolean,
): Promise<NotePlanLink[]> {
  const rows = await db.getAllAsync<{
    plan_id: string;
    ref: string;
    title: string;
    day: string | null;
    recurring: number;
  }>(
    "SELECT p.id AS plan_id, o.id AS ref, " +
      "CASE WHEN o.outcome IS NOT NULL AND " +
      PLAN_IS_LINKABLE +
      " THEN " +
      "COALESCE((SELECT series.title FROM plan_versions series WHERE series.plan_id = p.id " +
      "AND series.active = 1 AND series.weekdays <> 0 AND series.source_end IS NULL " +
      "ORDER BY series.source_start DESC LIMIT 1), v.title) " +
      "WHEN x.occurrence_id IS NULL THEN v.title ELSE x.title END AS title, " +
      "CASE WHEN o.outcome IS NOT NULL AND " +
      PLAN_IS_LINKABLE +
      " THEN NULL ELSE o.due_day END AS day, " +
      "CASE WHEN o.outcome IS NOT NULL AND " +
      PLAN_IS_LINKABLE +
      " THEN 1 ELSE 0 END AS recurring " +
      "FROM plans p JOIN plan_occurrences o ON o.id = (" +
      "SELECT candidate.id FROM plan_occurrences candidate WHERE candidate.plan_id = p.id " +
      "ORDER BY CASE WHEN candidate.outcome IS NULL THEN 0 ELSE 1 END, candidate.due_day DESC, candidate.id DESC LIMIT 1) " +
      "JOIN plan_versions v ON v.id = o.version_id AND v.plan_id = p.id " +
      "LEFT JOIN plan_occurrence_overrides x ON x.occurrence_id = o.id " +
      (available ? "WHERE NOT EXISTS " : "WHERE EXISTS ") +
      "(SELECT 1 FROM note_plan_links l WHERE l.note_id = ? AND l.plan_id = p.id) " +
      (available ? "AND " + PLAN_IS_LINKABLE + " " : "") +
      "ORDER BY p.creation_order DESC, p.id DESC",
    noteId,
  );
  return rows.map((row) => ({
    planId: row.plan_id,
    ref: row.ref,
    title: row.title,
    day: row.day,
    ...(row.recurring ? { recurring: true } : {}),
  }));
}

interface SavedNoteRow {
  id: string;
  kind: "ordinary" | "journal";
  day: string;
  zone: string;
  revision: number;
  archived_ms: number | null;
  pinned_ms: number | null;
  show_on_today: number;
}

function optionalLabel(value: string | null, max: number): string | null {
  if (value === null) return null;
  if (typeof value !== "string" || value.length > max)
    throw new Error("Invalid note label");
  return value.trim() || null;
}

function cleanDraft(input: NoteDraft): NoteDraft {
  if (!input || typeof input !== "object") throw new Error("Invalid note");
  requireDay(input.day);
  requireZone(input.zone);
  if (
    typeof input.body !== "string" ||
    input.body.length > 1_000_000 ||
    !input.body.trim()
  )
    throw new Error("Write a note before saving");
  if (
    typeof input.pinned !== "boolean" ||
    typeof input.showOnToday !== "boolean" ||
    (input.showOnToday && !input.pinned)
  )
    throw new Error("Show on Today requires a pinned note");
  if (!Array.isArray(input.tags) || input.tags.length > 20)
    throw new Error("Invalid note tags");
  const tags = new Map<string, string>();
  for (const value of input.tags) {
    const label = optionalLabel(value, 80);
    if (!label) continue;
    const key = noteTagKey(label);
    if (!tags.has(key)) tags.set(key, label);
  }
  if (input.id !== undefined) {
    requireNoteId(input.id);
    if (input.expectedRevision === undefined)
      throw new Error("Note revision required");
    requireRevision(input.expectedRevision);
  } else if (input.expectedRevision !== undefined) {
    throw new Error("Unexpected note revision");
  }
  return {
    ...(input.id === undefined
      ? {}
      : { id: input.id, expectedRevision: input.expectedRevision }),
    day: input.day,
    zone: input.zone,
    body: input.body,
    title: optionalLabel(input.title, 200),
    category: optionalLabel(input.category, 80),
    tags: [...tags.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([, label]) => label),
    pinned: input.pinned,
    showOnToday: input.showOnToday,
  };
}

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

async function signature(value: unknown): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    canonical(value),
  );
}

async function priorNoteCommand(
  db: SQLiteDatabase,
  intentId: string,
  fingerprint: string,
): Promise<string | null> {
  requireNoteId(intentId);
  const prior = await db.getFirstAsync<{
    fingerprint: string;
    note_id: string;
  }>(
    "SELECT fingerprint, note_id FROM applied_note_commands WHERE id = ?",
    intentId,
  );
  if (!prior) return null;
  if (prior.fingerprint !== fingerprint)
    throw new Error("Note intent already used");
  return prior.note_id;
}

async function recordCommand(
  db: SQLiteDatabase,
  intentId: string,
  fingerprint: string,
  noteId: string,
  now: number,
): Promise<void> {
  await db.runAsync(
    "INSERT INTO applied_note_commands (id, fingerprint, note_id, committed_ms) VALUES (?, ?, ?, ?)",
    intentId,
    fingerprint,
    noteId,
    now,
  );
}

async function requiredDetail(
  db: SQLiteDatabase,
  id: string,
): Promise<NoteDetail> {
  const result = await detail(db, id);
  if (!result) throw new NoteConflict(null);
  return result;
}

async function checkNoteRevision(
  db: SQLiteDatabase,
  id: string,
  expected: number,
): Promise<SavedNoteRow> {
  requireNoteId(id);
  requireRevision(expected);
  const row = await db.getFirstAsync<SavedNoteRow>(
    "SELECT id, kind, day, zone, revision, archived_ms, pinned_ms, show_on_today FROM notes WHERE id = ?",
    id,
  );
  if (!row || row.revision !== expected)
    throw new NoteConflict(await detail(db, id));
  return row;
}

async function replaceTags(
  db: SQLiteDatabase,
  id: string,
  tags: string[],
): Promise<void> {
  await db.runAsync("DELETE FROM note_tags WHERE note_id = ?", id);
  for (const label of tags) {
    await db.runAsync(
      "INSERT INTO note_tags (note_id, tag_key, label) VALUES (?, ?, ?)",
      id,
      noteTagKey(label),
      label,
    );
  }
}

export function saveNote(
  input: NoteDraft,
  intentId: string,
): Promise<NoteDetail> {
  // Capture and validate the draft before it enters the database queue.
  const draft = cleanDraft(input);
  return withProtectedDatabase(async (db) => {
    const fingerprint = await signature(["save", draft]);
    let result: NoteDetail | undefined;
    await db.withTransactionAsync(async () => {
      const prior = await priorNoteCommand(db, intentId, fingerprint);
      if (prior) {
        result = await requiredDetail(db, prior);
        return;
      }
      const now = Date.now();
      let id: string;
      if (draft.id !== undefined) {
        id = draft.id;
        const row = await checkNoteRevision(db, id, draft.expectedRevision!);
        if (row.kind !== "ordinary" || row.archived_ms !== null)
          throw new NoteConflict(
            await detail(db, id),
            "Note is unavailable for editing",
          );
        if (row.day !== draft.day || row.zone !== draft.zone)
          throw new Error("The original note date and zone cannot be changed");
        const current = await requiredDetail(db, id);
        const changedBody = current.body !== draft.body;
        const changedTags = canonical(current.tags) !== canonical(draft.tags);
        const changed =
          changedBody ||
          changedTags ||
          current.title !== draft.title ||
          current.category !== draft.category ||
          current.pinned !== draft.pinned ||
          current.showOnToday !== draft.showOnToday;
        if (changed) {
          await db.runAsync(
            "UPDATE notes SET title = ?, category = ?, search_title = ?, search_category = ?, " +
              "pinned_ms = ?, show_on_today = ?, updated_ms = ?, revision = revision + 1, " +
              "last_writing_ms = CASE WHEN ? = 1 THEN ? ELSE last_writing_ms END WHERE id = ?",
            draft.title,
            draft.category,
            draft.title === null ? null : noteSearchKey(draft.title),
            draft.category === null ? null : noteSearchKey(draft.category),
            draft.pinned ? (row.pinned_ms ?? now) : null,
            draft.showOnToday ? 1 : 0,
            now,
            changedBody ? 1 : 0,
            now,
            id,
          );
          if (changedBody) {
            const changedBlock = await db.runAsync(
              "UPDATE note_blocks SET body = ?, search_text = ?, updated_ms = ?, revision = revision + 1 " +
                "WHERE note_id = ? AND kind = 'text'",
              draft.body,
              noteSearchKey(draft.body),
              now,
              id,
            );
            if (changedBlock.changes !== 1)
              throw new Error("Invalid ordinary note blocks");
          }
          if (changedTags) await replaceTags(db, id, draft.tags);
        }
      } else {
        id = Crypto.randomUUID();
        await db.runAsync(
          "INSERT INTO notes (id, kind, day, zone, creation_order, created_ms, updated_ms, " +
            "last_writing_ms, revision, pinned_ms, show_on_today, title, category, search_title, search_category) " +
            "SELECT ?, 'ordinary', ?, ?, COALESCE(MAX(creation_order), -1) + 1, ?, ?, ?, 1, ?, ?, ?, ?, ?, ? FROM notes",
          id,
          draft.day,
          draft.zone,
          now,
          now,
          now,
          draft.pinned ? now : null,
          draft.showOnToday ? 1 : 0,
          draft.title,
          draft.category,
          draft.title === null ? null : noteSearchKey(draft.title),
          draft.category === null ? null : noteSearchKey(draft.category),
        );
        await db.runAsync(
          "INSERT INTO note_blocks (id, note_id, position, kind, body, search_text, created_ms, updated_ms, revision) " +
            "VALUES (?, ?, 0, 'text', ?, ?, ?, ?, 1)",
          Crypto.randomUUID(),
          id,
          draft.body,
          noteSearchKey(draft.body),
          now,
          now,
        );
        await replaceTags(db, id, draft.tags);
      }
      await recordCommand(db, intentId, fingerprint, id, now);
      result = await requiredDetail(db, id);
    });
    if (!result) throw new Error("Note unavailable");
    return result;
  });
}

export function applyNoteCommand(input: NoteCommand): Promise<NoteDetail> {
  const command = JSON.parse(JSON.stringify(input)) as NoteCommand;
  requireNoteId(command.id);
  requireNoteId(command.noteId);
  requireRevision(command.expectedRevision);
  return withProtectedDatabase(async (db) => {
    const fingerprint = await signature(["command", command]);
    let result: NoteDetail | undefined;
    await db.withTransactionAsync(async () => {
      const prior = await priorNoteCommand(db, command.id, fingerprint);
      if (prior) {
        result = await requiredDetail(db, prior);
        return;
      }
      const row = await checkNoteRevision(
        db,
        command.noteId,
        command.expectedRevision,
      );
      const now = Date.now();
      const archived = row.archived_ms !== null;
      if (archived && command.type !== "restore" && command.type !== "archive")
        throw new NoteConflict(await detail(db, row.id), "Note is archived");
      let changed = false;
      switch (command.type) {
        case "pin":
          if (row.kind !== "ordinary" || typeof command.pinned !== "boolean")
            throw new Error("Only ordinary notes can be pinned");
          changed = (row.pinned_ms !== null) !== command.pinned;
          if (changed)
            await db.runAsync(
              "UPDATE notes SET pinned_ms = ?, show_on_today = CASE WHEN ? = 1 THEN show_on_today ELSE 0 END, " +
                "updated_ms = ?, revision = revision + 1 WHERE id = ?",
              command.pinned ? now : null,
              command.pinned ? 1 : 0,
              now,
              row.id,
            );
          break;
        case "showOnToday":
          if (
            row.kind !== "ordinary" ||
            typeof command.enabled !== "boolean" ||
            (command.enabled && row.pinned_ms === null)
          )
            throw new Error("Show on Today requires a pinned note");
          changed = (row.show_on_today === 1) !== command.enabled;
          if (changed)
            await db.runAsync(
              "UPDATE notes SET show_on_today = ?, updated_ms = ?, revision = revision + 1 WHERE id = ?",
              command.enabled ? 1 : 0,
              now,
              row.id,
            );
          break;
        case "archive":
        case "restore": {
          const nextArchived = command.type === "archive";
          changed = archived !== nextArchived;
          if (changed)
            await db.runAsync(
              "UPDATE notes SET archived_ms = ?, pinned_ms = NULL, show_on_today = 0, " +
                "updated_ms = ?, revision = revision + 1 WHERE id = ?",
              nextArchived ? now : null,
              now,
              row.id,
            );
          break;
        }
        case "link":
          requireNoteId(command.planId);
          await linkNotePlanInTransaction(db, row.id, command.planId, now);
          break;
        case "unlink": {
          requireNoteId(command.planId);
          const removed = await db.runAsync(
            "DELETE FROM note_plan_links WHERE note_id = ? AND plan_id = ?",
            row.id,
            command.planId,
          );
          if (removed.changes)
            await db.runAsync(
              "UPDATE notes SET updated_ms = ?, revision = revision + 1 WHERE id = ?",
              now,
              row.id,
            );
          break;
        }
        default: {
          const exhaustive: never = command;
          throw new Error("Invalid note command: " + typeof exhaustive);
        }
      }
      await recordCommand(db, command.id, fingerprint, row.id, now);
      result = await requiredDetail(db, row.id);
    });
    if (!result) throw new Error("Note unavailable");
    return result;
  });
}
