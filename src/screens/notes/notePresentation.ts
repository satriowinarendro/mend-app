import { isCalendarDay } from "../../features/today/rules";
import type { NotePreview } from "../../features/notes/types";
import { noteSearchKey } from "../../features/notes/search";

const shortDay = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const monthYear = new Intl.DateTimeFormat(undefined, {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function noteDayLabel(day: string): string {
  return isCalendarDay(day)
    ? shortDay.format(new Date(day + "T12:00:00Z"))
    : day;
}

export function noteMonthLabel(month: string): string {
  const day = month + "-01";
  return isCalendarDay(day)
    ? monthYear.format(new Date(day + "T12:00:00Z"))
    : month;
}

/** Notes do not require a title. Use the saved excerpt when a short label is needed. */
export function noteDisplayTitle(
  note: Pick<NotePreview, "title" | "excerpt" | "kind">,
): string {
  return (
    note.title?.trim() ||
    note.excerpt.trim().split(/\r?\n/)[0]?.trim() ||
    (note.kind === "journal" ? "Journal" : "Note")
  );
}

export function noteMetadata(note: NotePreview): string {
  const labels = [
    noteDayLabel(note.day),
    ...(note.kind === "journal" ? ["Journal"] : []),
    ...(note.category ? [note.category] : []),
    ...note.tags.filter((tag) => tag !== note.category),
  ];
  return labels.join(" / ");
}

export function validNoteDateRange(
  from: string,
  through: string,
): string | null {
  if ((from && !isCalendarDay(from)) || (through && !isCalendarDay(through))) {
    return "Enter dates as YYYY-MM-DD.";
  }
  if (from && through && from > through) {
    return "The end date must be on or after the start date.";
  }
  return null;
}

export function noteDateFilterLabel(from: string, through: string): string {
  if (from && through) {
    const month = from.slice(0, 7);
    if (from === month + "-01" && through.slice(0, 7) === month) {
      const last = new Date(from + "T12:00:00Z");
      last.setUTCMonth(last.getUTCMonth() + 1);
      last.setUTCDate(0);
      if (last.toISOString().slice(0, 10) === through) {
        return new Intl.DateTimeFormat(undefined, {
          month: "long",
          timeZone: "UTC",
        }).format(new Date(from + "T12:00:00Z"));
      }
    }
    return from + " - " + through;
  }
  return from ? "From " + from : "Through " + through;
}

export function splitNoteMatch(
  value: string,
  search: string,
): [string, string, string] {
  const term = search.trim();
  const foldedTerm = noteSearchKey(term);
  const index = foldedTerm ? noteSearchKey(value).indexOf(foldedTerm) : -1;
  if (index < 0) return [value, "", ""];
  // Lowercasing can expand a character, for example İ. Map the folded
  // offsets back to the original text so the highlight stays aligned.
  let sourceOffset = 0;
  let foldedOffset = 0;
  let start = 0;
  let end = value.length;
  for (const character of value) {
    const nextFolded = foldedOffset + noteSearchKey(character).length;
    if (foldedOffset <= index && index < nextFolded) start = sourceOffset;
    sourceOffset += character.length;
    if (nextFolded >= index + foldedTerm.length) {
      end = sourceOffset;
      break;
    }
    foldedOffset = nextFolded;
  }
  return [value.slice(0, start), value.slice(start, end), value.slice(end)];
}

export type NoteListRow =
  | { kind: "month"; key: string; month: string; count: number }
  | { kind: "note"; key: string; note: NotePreview };

/** Group adjacent, already sorted records. A later page can continue the same month. */
export function noteListRows(
  notes: NotePreview[],
  counts: Record<string, number>,
  grouped: boolean,
): NoteListRow[] {
  const rows: NoteListRow[] = [];
  let previousMonth = "";
  for (const note of notes) {
    const month = note.day.slice(0, 7);
    if (grouped && month !== previousMonth) {
      rows.push({
        kind: "month",
        key: "month:" + month,
        month,
        count: counts[month] ?? 0,
      });
      previousMonth = month;
    }
    rows.push({ kind: "note", key: "note:" + note.id, note });
  }
  return rows;
}
