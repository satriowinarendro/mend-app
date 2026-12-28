/** Categories and tags are private, optional labels chosen by the user. */
export type NoteCategory = string;

export interface NotePreview {
  id: string;
  kind: "ordinary" | "journal";
  day: string;
  title: string | null;
  category: NoteCategory | null;
  tags: string[];
  excerpt: string;
  pinned: boolean;
  showOnToday: boolean;
  archived: boolean;
  linked: boolean;
  revision: number;
}

export interface NoteDetail extends NotePreview {
  zone: string;
  body: string;
}

export interface NoteDraft {
  /** Omit for a new ordinary note. */
  id?: string;
  expectedRevision?: number;
  day: string;
  zone: string;
  body: string;
  title: string | null;
  category: NoteCategory | null;
  tags: string[];
  pinned: boolean;
  showOnToday: boolean;
}

export interface NoteCursor {
  day: string;
  id: string;
}

export interface NoteListQuery {
  search?: string;
  from?: string;
  through?: string;
  tag?: string;
  filter?: "all" | "journal" | "pinned" | "linked" | "archive";
  cursor?: NoteCursor;
  limit?: number;
}

export interface NotePage {
  pins: NotePreview[];
  items: NotePreview[];
  nextCursor: NoteCursor | null;
  /** Total matching entries, including the pins shown separately. */
  total: number;
  /** Number of matching pins before the three-item display limit. */
  pinCount: number;
  /** Counts for the dated list, excluding the separately displayed pins. */
  monthCounts: Record<string, number>;
}

export type NoteCommand = {
  id: string;
  noteId: string;
  expectedRevision: number;
} & (
  | { type: "pin"; pinned: boolean }
  | { type: "showOnToday"; enabled: boolean }
  | { type: "archive" | "restore" }
  | { type: "link" | "unlink"; planId: string }
);

export interface NotePlanLink {
  planId: string;
  ref: string;
  title: string;
  day: string | null;
  /** Active series without a materialized open occurrence. */
  recurring?: boolean;
}

/** Minimal backlink data for a plan detail. */
export interface PlanNoteLink {
  id: string;
  kind: "ordinary" | "journal";
  day: string;
  revision: number;
}
