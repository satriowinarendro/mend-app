import { getPractice } from "../features/practices/catalog";
import { noteTagKey } from "../features/notes/search";
import {
  addPlanDays,
  planDayDistance,
  planWeekday,
} from "../features/plans/rules";
import {
  PORTABLE_SCHEMA,
  PORTABLE_COLLECTIONS,
  PORTABLE_MAX_BYTES,
  PORTABLE_MAX_DEPTH,
  PORTABLE_MAX_ROWS,
  type PortableRecords,
  type PortableRow,
} from "./portableSchema";

export function invalidBackup(): never {
  throw new Error("Invalid or unsupported backup");
}
export function utf8ByteLength(value: string): number {
  let bytes = 0;
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (c < 0x80) bytes++;
    else if (c < 0x800) bytes += 2;
    else if (
      c >= 0xd800 &&
      c <= 0xdbff &&
      i + 1 < value.length &&
      value.charCodeAt(i + 1) >= 0xdc00 &&
      value.charCodeAt(i + 1) <= 0xdfff
    ) {
      bytes += 4;
      i++;
    } else bytes += 3;
    if (bytes > PORTABLE_MAX_BYTES) return bytes;
  }
  return bytes;
}
// Scan before JSON.parse to detect duplicate keys after unescaping.
export function parseUniqueJson(input: string): unknown {
  if (typeof input !== "string" || utf8ByteLength(input) > PORTABLE_MAX_BYTES)
    invalidBackup();
  let i = 0;
  const whitespace = () => {
    while (i < input.length && /[ \t\n\r]/.test(input[i])) i++;
  };
  const quoted = (): string => {
    if (input[i] !== '"') return invalidBackup();
    const start = i++;
    while (i < input.length) {
      const ch = input[i++];
      if (ch === '"') {
        try {
          return JSON.parse(input.slice(start, i)) as string;
        } catch {
          return invalidBackup();
        }
      }
      if (ch === "\\") i++;
    }
    return invalidBackup();
  };
  const value = (depth: number): void => {
    if (depth > PORTABLE_MAX_DEPTH) invalidBackup();
    whitespace();
    const ch = input[i];
    if (ch === '"') {
      quoted();
      return;
    }
    if (ch === "{") {
      i++;
      whitespace();
      const keys = new Set<string>();
      if (input[i] === "}") {
        i++;
        return;
      }
      for (;;) {
        whitespace();
        const key = quoted();
        if (keys.has(key) || keys.size >= 100) invalidBackup();
        keys.add(key);
        whitespace();
        if (input[i++] !== ":") invalidBackup();
        value(depth + 1);
        whitespace();
        const end = input[i++];
        if (end === "}") return;
        if (end !== ",") invalidBackup();
      }
    }
    if (ch === "[") {
      i++;
      whitespace();
      if (input[i] === "]") {
        i++;
        return;
      }
      for (;;) {
        value(depth + 1);
        whitespace();
        const end = input[i++];
        if (end === "]") return;
        if (end !== ",") invalidBackup();
      }
    }
    for (const literal of ["true", "false", "null"]) {
      if (input.startsWith(literal, i)) {
        i += literal.length;
        return;
      }
    }
    const start = i;
    while (i < input.length && /[0-9eE+.\-]/.test(input[i])) i++;
    const number = input.slice(start, i);
    if (
      number.length > 40 ||
      !/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+\-]?\d+)?$/.test(number)
    )
      invalidBackup();
  };
  try {
    value(0);
    whitespace();
    if (i !== input.length) invalidBackup();
    return JSON.parse(input) as unknown;
  } catch {
    return invalidBackup();
  }
}
export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function exactKeys(
  value: Record<string, unknown>,
  keys: readonly string[],
): void {
  const actual = Object.keys(value);
  if (
    actual.length !== keys.length ||
    actual.some((key) => !keys.includes(key))
  )
    invalidBackup();
}
export function validateRecords(value: unknown): PortableRecords {
  if (!isObject(value)) return invalidBackup();
  exactKeys(value, PORTABLE_COLLECTIONS);
  let total = 0;
  for (const name of PORTABLE_COLLECTIONS) {
    const rows = value[name];
    if (!Array.isArray(rows) || (total += rows.length) > PORTABLE_MAX_ROWS)
      invalidBackup();
    const fields: Record<string, (v: unknown) => boolean> =
      PORTABLE_SCHEMA[name].fields;
    for (const row of rows) {
      if (!isObject(row)) invalidBackup();
      exactKeys(row, Object.keys(fields));
      for (const [key, check] of Object.entries(fields))
        if (!check(row[key])) invalidBackup();
    }
  }
  const records = value as PortableRecords;
  validateRelations(records);
  return records;
}

function validateRelations(r: PortableRecords): void {
  const unique = (rows: PortableRow[], ...keys: string[]): void => {
    const seen = new Set<string>();
    for (const row of rows) {
      const key = JSON.stringify(keys.map((k) => row[k]));
      if (seen.has(key)) invalidBackup();
      seen.add(key);
    }
  };
  const index = (
    rows: PortableRow[],
    key: string,
  ): Map<string | number | null, PortableRow> => {
    unique(rows, key);
    return new Map(rows.map((row) => [row[key], row]));
  };
  const ref = (
    map: Map<string | number | null, PortableRow>,
    key: string | number | null,
  ): PortableRow => map.get(key) ?? invalidBackup();
  const number = (v: string | number | null) => v as number;
  const str = (v: string | number | null) => v as string;
  if (r.preferences.length !== 1 || r.daily_check_in.length > 1)
    invalidBackup();
  unique(r.discovery_preferences, "key");
  const selections = index(r.practice_selections, "id");
  unique(r.practice_selections, "sort_order");
  unique(r.practice_periods, "id");
  const open = r.practice_periods
    .filter((p) => p.end_ms === null)
    .sort((a, b) => number(a.slot) - number(b.slot));
  if (open.length > 3 || open.some((p, i) => p.slot !== i)) invalidBackup();
  unique(open, "practice_id");
  for (const p of r.practice_periods) {
    ref(selections, p.practice_id);
    const ended = p.end_ms !== null;
    if (
      [p.end_day, p.end_zone, p.end_offset].some(
        (v) => (v !== null) !== ended,
      ) ||
      (ended && number(p.end_ms) < number(p.start_ms))
    )
      invalidBackup();
    const capturedDay = (instant: number, minutes: number) => {
      try {
        return new Date(instant + minutes * 60000).toISOString().slice(0, 10);
      } catch {
        return invalidBackup();
      }
    };
    if (
      capturedDay(number(p.start_ms), number(p.start_offset)) !== p.start_day ||
      (ended &&
        capturedDay(number(p.end_ms), number(p.end_offset)) !== p.end_day)
    )
      invalidBackup();
  }
  for (const key of ["slot", "practice_id"]) {
    const groups = new Map<string | number | null, PortableRow[]>();
    for (const p of r.practice_periods) {
      const group = groups.get(p[key]) ?? [];
      group.push(p);
      groups.set(p[key], group);
    }
    for (const group of groups.values()) {
      group.sort(
        (a, b) =>
          number(a.start_ms) - number(b.start_ms) ||
          number(a.end_ms ?? Number.MAX_SAFE_INTEGER) -
            number(b.end_ms ?? Number.MAX_SAFE_INTEGER),
      );
      let end = -Infinity;
      for (const p of group) {
        if (number(p.start_ms) < end) invalidBackup();
        end = p.end_ms === null ? Infinity : number(p.end_ms);
      }
    }
  }
  unique(r.pauses, "scope");
  for (const p of r.pauses)
    if (p.end_ms !== null && number(p.end_ms) <= number(p.start_ms))
      invalidBackup();
  unique(r.day_choices, "day");
  unique(r.daily_offers, "day");
  const plans = index(r.plans, "id");
  unique(r.plans, "creation_order");
  const versions = index(r.plan_versions, "id");
  const activeVersions = new Map<string | number | null, PortableRow[]>();
  const schedule = (v: PortableRow, date: string): void => {
    if (
      !str(v.title).trim() ||
      (v[date] === null &&
        (v.due_minute !== null ||
          v.weekdays !== 0 ||
          v.reminder_minute !== null ||
          v.reminder_offset_minutes !== null)) ||
      (v.fixed_ms === null) !== (v.zone === null) ||
      (v.fixed_ms !== null && (v[date] === null || v.due_minute === null)) ||
      (v.reminder_offset_minutes !== null &&
        (v[date] === null ||
          v.due_minute === null ||
          v.reminder_minute !== null)) ||
      (v.reminder_active === 1 &&
        v.reminder_minute === null &&
        v.reminder_offset_minutes === null)
    )
      invalidBackup();
  };
  for (const v of r.plan_versions) {
    ref(plans, v.plan_id);
    schedule(v, "anchor_day");
    if (
      (v.weekdays !== 0 &&
        (v.source_start === null || v.anchor_day === null)) ||
      (v.source_end !== null &&
        (v.source_start === null || str(v.source_end) <= str(v.source_start)))
    )
      invalidBackup();
    if (v.active === 1) {
      const group = activeVersions.get(v.plan_id) ?? [];
      group.push(v);
      activeVersions.set(v.plan_id, group);
    }
  }
  const plansWithVersions = new Set(r.plan_versions.map((v) => v.plan_id));
  for (const plan of r.plans)
    if (!plansWithVersions.has(plan.id)) invalidBackup();
  for (const group of activeVersions.values()) {
    group.sort((a, b) =>
      str(a.source_start ?? "").localeCompare(str(b.source_start ?? "")),
    );
    for (let i = 1; i < group.length; i++) {
      const prev = group[i - 1],
        curr = group[i];
      if (
        prev.source_end === null ||
        curr.source_start === null ||
        str(prev.source_end) > str(curr.source_start)
      )
        invalidBackup();
    }
  }
  const occurrences = index(r.plan_occurrences, "id");
  unique(r.plan_occurrences, "plan_id", "source_key");
  for (const o of r.plan_occurrences) {
    ref(plans, o.plan_id);
    const v = ref(versions, o.version_id);
    if (
      v.plan_id !== o.plan_id ||
      o.source_key !== (o.source_day ?? "later") ||
      o.id !== str(o.plan_id) + "~" + str(o.source_key) ||
      (o.outcome === null) !== (o.outcome_ms === null) ||
      (o.outcome !== null && o.addressed !== 1) ||
      (o.due_day === null && o.due_minute !== null)
    )
      invalidBackup();
    if (o.addressed !== 1 && v.active === 1) {
      if (o.source_day === null) {
        if (
          v.source_start !== null ||
          v.anchor_day !== null ||
          o.due_day !== null ||
          o.due_minute !== null
        )
          invalidBackup();
      } else {
        if (
          v.source_start === null ||
          v.anchor_day === null ||
          str(o.source_day) < str(v.source_start) ||
          (v.source_end !== null && str(o.source_day) >= str(v.source_end))
        )
          invalidBackup();
        const day = addPlanDays(
          str(v.anchor_day),
          planDayDistance(str(v.source_start), str(o.source_day)),
        );
        const first = o.source_day === v.source_start;
        const allowed =
          first && v.skip_first === 1
            ? false
            : first && (v.weekdays === 0 || v.include_start === 1)
              ? true
              : (number(v.weekdays) & (1 << planWeekday(day))) !== 0;
        if (!allowed || o.due_day !== day || o.due_minute !== v.due_minute)
          invalidBackup();
      }
    }
  }
  unique(r.plan_occurrence_overrides, "occurrence_id");
  for (const x of r.plan_occurrence_overrides) {
    const o = ref(occurrences, x.occurrence_id);
    schedule(x, "day");
    if (
      o.addressed !== 1 ||
      o.due_day !== x.day ||
      o.due_minute !== x.due_minute
    )
      invalidBackup();
  }
  unique(r.plan_reminder_choices, "ref");
  const overrides = new Map(
    r.plan_occurrence_overrides.map((x) => [x.occurrence_id, x]),
  );
  for (const c of r.plan_reminder_choices) {
    const o = ref(occurrences, c.ref),
      v = overrides.get(c.ref) ?? ref(versions, o.version_id);
    if (
      o.outcome !== null ||
      o.due_day === null ||
      (v.reminder_minute === null && v.reminder_offset_minutes === null) ||
      (v.weekdays !== 0 && (c.snooze_ms === null || v.reminder_active !== 1))
    )
      invalidBackup();
    if (c.snooze_ms !== null) {
      const localTrigger =
        Date.parse(str(o.due_day) + "T00:00:00Z") +
        (v.reminder_offset_minutes === null
          ? number(v.reminder_minute)
          : number(o.due_minute) - number(v.reminder_offset_minutes)) *
          60000;
      const exact =
        v.reminder_offset_minutes !== null && v.fixed_ms !== null
          ? number(v.fixed_ms) - number(v.reminder_offset_minutes) * 60000
          : null;
      const earliest = exact ?? localTrigger - 14 * 3600000,
        latest = exact ?? localTrigger + 14 * 3600000;
      if (
        number(c.snooze_ms) <= earliest ||
        number(c.snooze_ms) >= latest + 3600000
      )
        invalidBackup();
    }
  }
  unique(r.transition_reminders, "id");
  const notes = index(r.notes, "id");
  unique(r.notes, "creation_order");
  unique(
    r.notes.filter((n) => n.kind === "journal"),
    "day",
  );
  for (const n of r.notes)
    if (
      n.show_on_today === 1 &&
      (n.pinned_ms === null || n.archived_ms !== null)
    )
      invalidBackup();
  unique(r.note_blocks, "id");
  unique(r.note_blocks, "note_id", "position");
  unique(
    r.note_blocks.filter((b) => b.kind === "answer"),
    "note_id",
    "practice_id",
  );
  for (const b of r.note_blocks) {
    const n = ref(notes, b.note_id);
    const answerFields = [
      "practice_id",
      "practice_label",
      "question_version",
      "question",
      "answer_key",
      "answer_label",
      "answered_ms",
    ];
    if (b.kind === "answer") {
      if (
        n.kind !== "journal" ||
        b.body !== null ||
        b.prompt_id !== null ||
        b.template_id !== null ||
        answerFields.some((k) => b[k] === null)
      )
        invalidBackup();
      const p = getPractice(str(b.practice_id));
      if (
        p &&
        p.checkIn.version === b.question_version &&
        !p.checkIn.options.some((o) => o.key === b.answer_key)
      )
        invalidBackup();
    } else if (
      b.body === null ||
      answerFields.some((k) => b[k] !== null) ||
      (b.kind === "prompt"
        ? b.prompt_id === null
        : b.prompt_id !== null || b.template_id !== null)
    )
      invalidBackup();
  }
  const tags = new Set<string>();
  for (const t of r.note_tags) {
    ref(notes, t.note_id);
    const normalized = noteTagKey(str(t.label));
    const key = JSON.stringify([t.note_id, normalized]);
    if (!normalized || tags.has(key)) invalidBackup();
    tags.add(key);
  }
  unique(r.note_plan_links, "note_id", "plan_id");
  for (const l of r.note_plan_links) {
    ref(notes, l.note_id);
    ref(plans, l.plan_id);
  }
  unique(r.capacity_events, "id");
  for (const e of r.capacity_events) {
    const n = ref(notes, e.note_id);
    if (n.kind !== "journal") invalidBackup();
    try {
      const day = new Date(
        number(e.recorded_ms) + number(e.offset_minutes) * 60000,
      )
        .toISOString()
        .slice(0, 10);
      if (day !== n.day) invalidBackup();
    } catch {
      invalidBackup();
    }
  }
  unique(r.assessments, "practice_id", "end_day");
  for (const a of r.assessments) {
    if (planDayDistance(str(a.start_day), str(a.end_day)) !== 6)
      invalidBackup();
    const valid =
      a.mode === "standalone"
        ? ["manageable", "mixed", "hard", "unsure"]
        : ["easier", "same", "harder", "too_soon"];
    if (!valid.includes(str(a.answer_key))) invalidBackup();
    if (a.mode === "standalone") {
      if (a.reference_start_day !== null || a.reference_end_day !== null)
        invalidBackup();
    } else if (
      a.reference_start_day === null ||
      a.reference_end_day === null ||
      planDayDistance(str(a.reference_start_day), str(a.reference_end_day)) !==
        6 ||
      planDayDistance(str(a.reference_end_day), str(a.start_day)) !== 1
    )
      invalidBackup();
  }
  unique(r.legacy_context, "id");
}
