import { isCalendarDay } from "../features/today/rules";
import { DISCOVERY_KEYS } from "../features/practices/types";

type Rule = (value: unknown) => boolean;
type TableSpec = { fields: Record<string, Rule>; order: string };
const integer =
  (min: number, max: number): Rule =>
  (v) =>
    typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
const string =
  (max: number, min = 1): Rule =>
  (v) =>
    typeof v === "string" && v.length >= min && v.length <= max;
const oneOf =
  (...values: readonly string[]): Rule =>
  (v) =>
    typeof v === "string" && values.includes(v);
const nullable =
  (rule: Rule): Rule =>
  (v) =>
    v === null || rule(v);
const id: Rule = (v) =>
  string(200)(v) && !/[\u0000-\u001f\u007f]/.test(v as string);
const uuid: Rule = (v) =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const day: Rule = (v) =>
  typeof v === "string" &&
  v >= "1900-01-01" &&
  v <= "9998-12-31" &&
  isCalendarDay(v);
const zones = new Map<string, boolean>();
const zone: Rule = (v) => {
  if (!string(100)(v)) return false;
  const name = v as string;
  const cached = zones.get(name);
  if (cached !== undefined) return cached;
  let valid = true;
  try {
    new Intl.DateTimeFormat("en", { timeZone: name });
  } catch {
    valid = false;
  }
  if (zones.size < 500) zones.set(name, valid);
  return valid;
};
const text = string(1_000_000, 0),
  label = string(200);
const ms = integer(-8_640_000_000_000_000, 8_640_000_000_000_000);
const bool = integer(0, 1),
  uint = integer(0, Number.MAX_SAFE_INTEGER);
const rev = integer(1, Number.MAX_SAFE_INTEGER),
  minute = integer(0, 1439);
const offset = integer(-840, 840),
  weekdays = integer(0, 127),
  reminderOffset = integer(0, 524160);

// Complete v1 wire allowlist. SQL identifiers come only from this module.
export const PORTABLE_SCHEMA = {
  preferences: {
    fields: { id: integer(1, 1), setup_complete: bool },
    order: "id",
  },
  daily_check_in: {
    fields: { id: integer(1, 1), minute, enabled: bool, revision: rev },
    order: "id",
  },
  discovery_preferences: {
    fields: { key: oneOf(...DISCOVERY_KEYS) },
    order: "key",
  },
  practice_selections: {
    fields: {
      id,
      sort_order: uint,
      reason: nullable(string(1024, 0)),
      behavior: nullable(string(1024, 0)),
      cue: nullable(string(1024, 0)),
      response: nullable(string(1024, 0)),
    },
    order: "sort_order, id",
  },
  practice_periods: {
    fields: {
      id,
      practice_id: id,
      slot: integer(0, 2),
      start_day: day,
      start_ms: ms,
      start_zone: zone,
      start_offset: offset,
      end_day: nullable(day),
      end_ms: nullable(ms),
      end_zone: nullable(zone),
      end_offset: nullable(offset),
    },
    order: "start_ms, id",
  },
  pauses: {
    fields: {
      scope: oneOf("contact", "full"),
      start_ms: ms,
      end_ms: nullable(ms),
    },
    order: "scope",
  },
  day_choices: {
    fields: { day, day_type: nullable(oneOf("office", "home")), rest: bool },
    order: "day",
  },
  daily_offers: {
    fields: { day, prompt_id: id, version: rev, reserved_ms: ms },
    order: "day",
  },
  plans: {
    fields: {
      id: uuid,
      creation_order: uint,
      created_ms: ms,
      updated_ms: ms,
      revision: rev,
    },
    order: "creation_order, id",
  },
  plan_versions: {
    fields: {
      id,
      plan_id: id,
      source_start: nullable(day),
      source_end: nullable(day),
      active: bool,
      skip_first: bool,
      include_start: bool,
      anchor_day: nullable(day),
      title: label,
      due_minute: nullable(minute),
      weekdays,
      promise: bool,
      reminder_minute: nullable(minute),
      reminder_offset_minutes: nullable(reminderOffset),
      fixed_ms: nullable(ms),
      zone: nullable(zone),
      reminder_active: bool,
      practice_id: nullable(id),
    },
    order: "plan_id, source_start, id",
  },
  plan_occurrences: {
    fields: {
      id,
      plan_id: id,
      version_id: id,
      source_day: nullable(day),
      source_key: id,
      due_day: nullable(day),
      due_minute: nullable(minute),
      addressed: bool,
      outcome: nullable(oneOf("kept", "changed", "missed", "cancelled")),
      outcome_ms: nullable(ms),
    },
    order: "plan_id, source_key, id",
  },
  plan_occurrence_overrides: {
    fields: {
      occurrence_id: id,
      day: nullable(day),
      title: label,
      due_minute: nullable(minute),
      weekdays,
      promise: bool,
      reminder_minute: nullable(minute),
      reminder_offset_minutes: nullable(reminderOffset),
      fixed_ms: nullable(ms),
      zone: nullable(zone),
      reminder_active: bool,
      practice_id: nullable(id),
    },
    order: "occurrence_id",
  },
  plan_reminder_choices: {
    fields: { ref: id, snooze_ms: nullable(ms) },
    order: "ref",
  },
  transition_reminders: {
    fields: {
      id: uuid,
      label: string(100, 0),
      minute,
      weekdays: integer(1, 127),
      enabled: bool,
      revision: rev,
      created_ms: ms,
      updated_ms: ms,
    },
    order: "id",
  },
  notes: {
    fields: {
      id,
      kind: oneOf("ordinary", "journal"),
      day,
      zone,
      creation_order: uint,
      created_ms: ms,
      updated_ms: ms,
      last_writing_ms: nullable(ms),
      revision: rev,
      archived_ms: nullable(ms),
      pinned_ms: nullable(ms),
      show_on_today: bool,
      title: nullable(label),
      category: nullable(label),
    },
    order: "creation_order, id",
  },
  note_blocks: {
    fields: {
      id,
      note_id: id,
      position: uint,
      kind: oneOf("text", "prompt", "marker", "answer"),
      body: nullable(text),
      prompt_id: nullable(id),
      template_id: nullable(id),
      practice_id: nullable(id),
      practice_label: nullable(label),
      question_version: nullable(rev),
      question: nullable(string(2000)),
      answer_key: nullable(id),
      answer_label: nullable(string(2000)),
      answered_ms: nullable(ms),
      created_ms: ms,
      updated_ms: ms,
      revision: rev,
    },
    order: "note_id, position, id",
  },
  note_tags: {
    fields: { note_id: id, label: string(80) },
    order: "note_id, tag_key",
  },
  note_plan_links: {
    fields: { note_id: id, plan_id: id },
    order: "note_id, plan_id",
  },
  capacity_events: {
    fields: {
      id,
      note_id: id,
      level: oneOf("plenty", "enough", "low", "drained"),
      recorded_ms: ms,
      zone,
      offset_minutes: offset,
      created_ms: ms,
      updated_ms: ms,
      revision: rev,
    },
    order: "note_id, recorded_ms, id",
  },
  assessments: {
    fields: {
      practice_id: id,
      start_day: day,
      end_day: day,
      mode: oneOf("standalone", "comparison"),
      question: string(2000),
      answer_key: id,
      answer_label: string(2000),
      reference_start_day: nullable(day),
      reference_end_day: nullable(day),
      revision: rev,
      saved_ms: ms,
    },
    order: "practice_id, end_day",
  },
  legacy_context: {
    fields: {
      id,
      source_format: oneOf("mend-legacy"),
      kind: oneOf(
        "area_reference",
        "capacity_label",
        "stress_flag",
        "custom_text",
      ),
      original_label: text,
      original_day: nullable(day),
      original_ms: nullable(ms),
    },
    order: "id",
  },
} satisfies Record<string, TableSpec>;

export type PortableCollection = keyof typeof PORTABLE_SCHEMA;
export type PortableRow = Record<string, string | number | null>;
export type PortableRecords = Record<PortableCollection, PortableRow[]>;
export const PORTABLE_COLLECTIONS = Object.keys(
  PORTABLE_SCHEMA,
) as PortableCollection[];
export const PORTABLE_MAX_BYTES = 4 * 1024 * 1024;
export const PORTABLE_MAX_ROWS = 20_000;
export const PORTABLE_MAX_DEPTH = 8;
