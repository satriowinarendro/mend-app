import type { SQLiteDatabase } from "expo-sqlite";

// A journal is visible when it has writing, an answer or a capacity event.
// Its answer and capacity fields never enter text search or previews.
export const NOTE_HAS_CONTENT = `(EXISTS (
  SELECT 1 FROM note_blocks b WHERE b.note_id = n.id AND
    (b.kind = 'answer' OR (b.kind IN ('text', 'prompt') AND length(trim(b.body, char(9)||char(10)||char(13)||' ')) > 0))
) OR EXISTS (
  SELECT 1 FROM capacity_events c WHERE c.note_id = n.id
))`;

// A repeating plan remains open between occurrences. No occurrence needs to
// be generated merely to display or link the plan.
export const PLAN_IS_LINKABLE = `(EXISTS (
  SELECT 1 FROM plan_occurrences open_item WHERE open_item.plan_id = p.id AND open_item.outcome IS NULL
) OR EXISTS (
  SELECT 1 FROM plan_versions series WHERE series.plan_id = p.id AND series.active = 1
    AND series.weekdays <> 0 AND series.source_end IS NULL
))`;

export function requireNoteId(id: string): void {
  if (typeof id !== "string" || !id.length || id.length > 200)
    throw new Error("Invalid note ID");
}

/** Must be called inside the caller's transaction. */
export async function requireLinkableNote(
  db: SQLiteDatabase,
  noteId: string,
): Promise<void> {
  requireNoteId(noteId);
  const row = await db.getFirstAsync<{ id: string }>(
    `SELECT n.id FROM notes n WHERE n.id = ? AND n.archived_ms IS NULL
     AND (n.kind = 'ordinary' OR ${NOTE_HAS_CONTENT})`,
    noteId,
  );
  if (!row) throw new Error("Note is unavailable for linking");
}

/** Must be called inside the caller's transaction. No schedule fields change. */
export async function linkNotePlanInTransaction(
  db: SQLiteDatabase,
  noteId: string,
  planId: string,
  now: number,
): Promise<boolean> {
  await requireLinkableNote(db, noteId);
  requireNoteId(planId);
  const existing = await db.getFirstAsync<{ plan_id: string }>(
    "SELECT plan_id FROM note_plan_links WHERE note_id = ? AND plan_id = ?",
    noteId,
    planId,
  );
  if (existing) return false;
  const plan = await db.getFirstAsync<{ id: string }>(
    "SELECT p.id FROM plans p WHERE p.id = ? AND " + PLAN_IS_LINKABLE,
    planId,
  );
  if (!plan) throw new Error("Only open plans can be linked");
  const inserted = await db.runAsync(
    "INSERT OR IGNORE INTO note_plan_links (note_id, plan_id) VALUES (?, ?)",
    noteId,
    planId,
  );
  if (!inserted.changes) return false;
  await db.runAsync(
    "UPDATE notes SET updated_ms = ?, revision = revision + 1 WHERE id = ?",
    now,
    noteId,
  );
  return true;
}
