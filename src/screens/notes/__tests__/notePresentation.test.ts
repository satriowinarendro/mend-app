import type { NotePreview } from "../../../features/notes/types";
import {
  noteDateFilterLabel,
  noteDisplayTitle,
  noteListRows,
  splitNoteMatch,
  validNoteDateRange,
} from "../notePresentation";

function note(id: string, day: string): NotePreview {
  return {
    id,
    day,
    kind: "ordinary",
    title: null,
    category: null,
    tags: [],
    excerpt: "A detail to remember",
    pinned: false,
    showOnToday: false,
    archived: false,
    linked: false,
    revision: 1,
  };
}

describe("Notes retrieval presentation", () => {
  it("groups a continued month once across loaded pages", () => {
    const rows = noteListRows(
      [
        note("a", "2026-12-22"),
        note("b", "2026-12-01"),
        note("c", "2026-11-30"),
      ],
      { "2026-12": 14, "2026-11": 9 },
      true,
    );
    expect(rows.map((row) => row.key)).toEqual([
      "month:2026-12",
      "note:a",
      "note:b",
      "month:2026-11",
      "note:c",
    ]);
    expect(rows[0]).toMatchObject({ count: 14 });
    expect(noteListRows([note("a", "2026-12-22")], {}, false)).toHaveLength(1);
  });

  it("uses optional titles and supports untitled and journal-only entries", () => {
    expect(
      noteDisplayTitle({
        title: "A title",
        excerpt: "Writing",
        kind: "ordinary",
      }),
    ).toBe("A title");
    expect(
      noteDisplayTitle({ title: null, excerpt: "Writing", kind: "ordinary" }),
    ).toBe("Writing");
    expect(
      noteDisplayTitle({ title: null, excerpt: "", kind: "journal" }),
    ).toBe("Journal");
  });

  it("validates real dates and identifies complete months", () => {
    expect(validNoteDateRange("2026-02-30", "")).toBeTruthy();
    expect(validNoteDateRange("2026-12-31", "2026-12-01")).toBeTruthy();
    expect(validNoteDateRange("2024-02-01", "2024-02-29")).toBeNull();
    expect(noteDateFilterLabel("2026-10-01", "2026-10-31")).toBe(
      new Intl.DateTimeFormat(undefined, {
        month: "long",
        timeZone: "UTC",
      }).format(new Date("2026-10-01T12:00:00Z")),
    );
    expect(noteDateFilterLabel("2026-10-01", "")).toBe("From 2026-10-01");
    expect(noteDateFilterLabel("", "2026-10-31")).toBe("Through 2026-10-31");
    expect(noteDateFilterLabel("2026-10-02", "2026-10-31")).toBe(
      "2026-10-02 - 2026-10-31",
    );
  });

  it("highlights using the same case folding as storage, including expanded characters", () => {
    expect(splitNoteMatch("Café after work", "CAFÉ")).toEqual([
      "",
      "Café",
      " after work",
    ]);
    expect(splitNoteMatch("İstanbul dinner", "DINNER")).toEqual([
      "İstanbul ",
      "dinner",
      "",
    ]);
    expect(splitNoteMatch("İstanbul", "i")).toEqual(["", "İ", "stanbul"]);
    expect(splitNoteMatch("Nothing here", "missing")).toEqual([
      "Nothing here",
      "",
      "",
    ]);
  });
});
