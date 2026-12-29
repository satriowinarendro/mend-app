// Browser-only synthetic storage. No real records or device services are accessed.
const query = new URLSearchParams(location.search);
const today = new Date();
function dayAt(offset) {
  const date = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() + offset,
    12,
  );
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
function idAt(n) {
  return "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
}
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
let serial = 10000;
const notes = new Map();
const plans = new Map();
const receipts = new Map();
// The first records reproduce the approved browse, search and filter examples.
const samples = [
  {
    day: "2026-10-12",
    title: "After a long workday",
    tags: ["Preference"],
    body: "Dinner first, then talk if we both feel up to it. Ask what would help before jumping in with advice.",
  },
  {
    day: "2026-12-26",
    title: "Ask before offering advice",
    body: "Give the other person time to answer.",
    pinned: true,
  },
  {
    day: "2026-12-25",
    title: "A quiet hour after work",
    body: "Leave a little time to unwind.",
    pinned: true,
  },
  {
    day: "2026-12-24",
    title: "Our favorite walking routes",
    body: "The path near the park is quieter in the morning.",
    pinned: true,
  },
  {
    day: "2026-12-20",
    title: "A walk after dinner",
    category: "Good moment",
    body: "We left our phones at home.",
  },
  {
    day: "2026-12-09",
    title: "Dinner for two",
    category: "Idea",
    body: "Try the new place near the park.",
  },
  {
    day: "2026-11-28",
    title: "An early dinner on weekdays",
    tags: ["Preference"],
    body: "Leave a little time to unwind.",
  },
  {
    day: "2026-10-03",
    title: "A quiet dinner at home",
    tags: ["Preference"],
    body: "Save the restaurant for Saturday.",
  },
  ...Array.from({ length: 5 }, (_, i) => ({
    day: "2026-11-" + String(25 - i).padStart(2, "0"),
    title: [
      "A reminder to pause",
      "A helpful question",
      "A favorite recipe",
      "Time for a walk",
      "A small win",
    ][i],
    body: "A detail to remember.",
    pinned: true,
  })),
  ...Array.from({ length: 13 }, (_, i) => ({
    day: "2026-09-" + String(30 - i).padStart(2, "0"),
    title: "Dinner idea " + (i + 1),
    body: "A fictional dinner idea to remember.",
  })),
  ...Array.from({ length: 24 }, (_, i) => ({
    day:
      "2026-12-" + String(i === 0 ? 18 : Math.max(1, 18 - i)).padStart(2, "0"),
    title:
      i === 0 ? "Try a slower Sunday morning" : "A detail to remember " + i,
    category: "Idea",
    body: i === 0 ? "" : "A fictional moment from the notes fixture.",
  })),
];
function earlierDay(offset) {
  const date = new Date(Date.UTC(2026, 8, 1 - Math.floor(offset / 3), 12));
  return date.toISOString().slice(0, 10);
}
if (query.get("seeded") === "1") {
  for (let i = 0; i < 500; i++) {
    const sample = samples[i] || {};
    notes.set(idAt(i + 1), {
      id: idAt(i + 1),
      kind: "ordinary",
      day: sample.day || earlierDay(i - samples.length),
      zone,
      title: sample.title || null,
      category: sample.category || null,
      tags: sample.tags || [],
      body:
        sample.body ??
        "A detail to remember " +
          i +
          ". A fictional moment from the notes fixture.",
      pinned: !!sample.pinned,
      showOnToday: false,
      archived: i === 499,
      linked: false,
      revision: 1,
    });
    if (i === 499) {
      const archived = notes.get(idAt(i + 1));
      archived.title = "An archived detail";
      archived.body = "A dinner detail saved in the archive.";
    }
  }
  notes.set(idAt(600), {
    id: idAt(600),
    kind: "journal",
    day: "2026-10-01",
    zone,
    title: null,
    category: null,
    tags: [],
    body: "A journal thought from the fixture.",
    pinned: false,
    showOnToday: false,
    archived: false,
    linked: false,
    revision: 1,
  });
}
for (const [index, title] of [
  "Ask about the appointment",
  "Water the plants",
].entries()) {
  const id = idAt(800 + index);
  plans.set(id, {
    planId: id,
    ref: id + "~" + dayAt(0),
    title,
    day: dayAt(0),
    time: index === 0 ? 1140 : null,
    links: new Set(),
  });
}
function preview(note, term = "") {
  const index = term ? note.body.toLowerCase().indexOf(term.toLowerCase()) : -1;
  const start = index < 0 ? 0 : Math.max(0, index - 30);
  const { body, zone: _zone, ...rest } = note;
  return {
    ...rest,
    tags: [...note.tags],
    excerpt: body.slice(start, start + 180),
    linked: [...plans.values()].some((plan) => plan.links.has(note.id)),
  };
}
function detail(note) {
  return note ? { ...preview(note), body: note.body, zone: note.zone } : null;
}
export class NoteConflict extends Error {
  constructor(current) {
    super("Note changed");
    this.current = current;
  }
}
export async function readNoteDetail(id) {
  return detail(notes.get(id));
}
export async function isPlanSourceNote(id) {
  const note = notes.get(id);
  return !!note && note.kind === "ordinary" && !note.archived;
}
export async function listNotes(query = {}) {
  const filter = query.filter || "all";
  const search = (query.search || "").trim().toLowerCase();
  const matching = [...notes.values()]
    .filter(
      (note) =>
        note.archived === (filter === "archive") &&
        (filter !== "journal" || note.kind === "journal") &&
        (filter !== "pinned" || note.pinned) &&
        (filter !== "linked" || preview(note).linked) &&
        (!query.from || note.day >= query.from) &&
        (!query.through || note.day <= query.through) &&
        (!query.tag ||
          note.tags.some(
            (tag) => tag.toLowerCase() === query.tag.toLowerCase(),
          )) &&
        (!search ||
          [note.title, note.category, note.body, ...note.tags]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(search)),
    )
    .sort((a, b) => b.day.localeCompare(a.day) || b.id.localeCompare(a.id));
  const showPins =
    filter === "all" && !search && !query.tag && !query.from && !query.through;
  const pinCount = showPins ? matching.filter((note) => note.pinned).length : 0;
  const pins = showPins
    ? matching.filter((note) => note.pinned).slice(0, 3)
    : [];
  const rest = matching.filter((note) => !pins.includes(note));
  const monthCounts = {};
  for (const note of rest) {
    const month = note.day.slice(0, 7);
    monthCounts[month] = (monthCounts[month] || 0) + 1;
  }
  const after = query.cursor
    ? rest.filter(
        (note) =>
          note.day < query.cursor.day ||
          (note.day === query.cursor.day && note.id < query.cursor.id),
      )
    : rest;
  const limit = query.limit || 30;
  const items = after.slice(0, limit);
  const last = items[items.length - 1];
  return {
    pins: pins.map((note) => preview(note, search)),
    items: items.map((note) => preview(note, search)),
    nextCursor:
      after.length > limit && last ? { day: last.day, id: last.id } : null,
    total: matching.length,
    pinCount,
    monthCounts,
  };
}
export async function listNoteTags() {
  return [
    ...new Set(
      [...notes.values()]
        .filter((note) => !note.archived)
        .flatMap((note) => note.tags),
    ),
  ].sort();
}
export async function readTodayNotes() {
  return [...notes.values()]
    .filter((note) => !note.archived && note.pinned && note.showOnToday)
    .slice(0, 3)
    .map((note) => preview(note));
}
function receipt(id, payload, write) {
  const signature = JSON.stringify(payload);
  if (receipts.has(id)) {
    const previous = receipts.get(id);
    if (previous.signature !== signature)
      throw new Error("Intent already used");
    return detail(notes.get(previous.noteId));
  }
  const note = write();
  receipts.set(id, { signature, noteId: note.id });
  return detail(note);
}
export async function saveNote(draft, intentId) {
  return receipt(intentId, draft, () => {
    const old = draft.id ? notes.get(draft.id) : null;
    if (
      draft.id &&
      (!old || old.archived || old.revision !== draft.expectedRevision)
    )
      throw new NoteConflict(detail(old));
    if (!draft.body.trim() || (draft.showOnToday && !draft.pinned))
      throw new Error("Invalid note");
    const id = draft.id || idAt(serial++);
    const note = {
      ...old,
      ...draft,
      id,
      kind: "ordinary",
      archived: false,
      revision: (old?.revision || 0) + 1,
    };
    notes.set(id, note);
    return note;
  });
}
export async function applyNoteCommand(command) {
  return receipt(command.id, command, () => {
    const old = notes.get(command.noteId);
    if (!old || old.revision !== command.expectedRevision)
      throw new NoteConflict(detail(old));
    const note = { ...old, revision: old.revision + 1 };
    if (command.type === "pin") {
      note.pinned = command.pinned;
      if (!note.pinned) note.showOnToday = false;
    }
    if (command.type === "showOnToday") {
      if (!note.pinned) throw new Error("Pin first");
      note.showOnToday = command.enabled;
    }
    if (command.type === "archive" || command.type === "restore") {
      note.archived = command.type === "archive";
      note.pinned = false;
      note.showOnToday = false;
    }
    if (command.type === "link" || command.type === "unlink") {
      const plan = plans.get(command.planId);
      if (!plan) throw new Error("Missing plan");
      if (command.type === "link") plan.links.add(note.id);
      else plan.links.delete(note.id);
    }
    notes.set(note.id, note);
    return note;
  });
}
function planView(plan) {
  return {
    planId: plan.planId,
    ref: plan.ref,
    title: plan.title,
    day: plan.day,
  };
}
export async function listNotePlans(noteId) {
  return [...plans.values()]
    .filter((plan) => plan.links.has(noteId))
    .map(planView);
}
export async function listLinkablePlans(noteId) {
  return [...plans.values()]
    .filter((plan) => !plan.links.has(noteId))
    .map(planView);
}
export async function readPlanNotes(planId) {
  const plan = plans.get(planId);
  return plan
    ? [...plan.links]
        .map((id) => notes.get(id))
        .filter((note) => note && !note.archived)
        .map((note) => preview(note))
    : [];
}
export async function createPlan(draft, _intentId, sourceNoteId) {
  if (sourceNoteId && !(await isPlanSourceNote(sourceNoteId)))
    throw new Error("Source unavailable");
  const id = idAt(serial++);
  const ref = id + "~" + (draft.day || "later");
  const plan = {
    ...draft,
    planId: id,
    ref,
    title: draft.title,
    day: draft.day,
    links: new Set(sourceNoteId ? [sourceNoteId] : []),
    revision: 1,
  };
  plans.set(id, plan);
  if (sourceNoteId) {
    const note = notes.get(sourceNoteId);
    notes.set(sourceNoteId, { ...note, revision: note.revision + 1 });
  }
  return {
    ...draft,
    planId: id,
    ref,
    sourceDay: draft.day,
    revision: 1,
    creationOrder: serial,
    outcome: null,
  };
}
function planItem(plan) {
  if (!plan) return null;
  return {
    title: plan.title,
    day: plan.day,
    time: plan.time ?? null,
    weekdays: plan.weekdays ?? [],
    promise: plan.promise ?? false,
    reminderTime: plan.reminderTime ?? null,
    practiceId: plan.practiceId ?? null,
    ...(plan.reminderOffsetMinutes === undefined
      ? {}
      : { reminderOffsetMinutes: plan.reminderOffsetMinutes }),
    planId: plan.planId,
    ref: plan.ref,
    sourceDay: plan.day,
    revision: plan.revision ?? 1,
    creationOrder: Number(plan.planId.slice(-6)),
    outcome: plan.outcome ?? null,
  };
}
export async function readPlanDay(day) {
  const items = [...plans.values()].map(planItem);
  return {
    items: items.filter((item) => item.day === day),
    later: items.filter((item) => item.day === null),
    earlierOpen: [],
    routines: items.filter((item) => item.weekdays.length),
  };
}
export async function readTodayPlans(day) {
  const result = await readPlanDay(day);
  return { items: result.items, earlierOpen: result.earlierOpen };
}
export async function readPlanOccurrence(ref) {
  return planItem([...plans.values()].find((plan) => plan.ref === ref));
}
export async function editPlan(ref, draft) {
  const plan = [...plans.values()].find((item) => item.ref === ref);
  if (!plan) throw new Error("Plan unavailable");
  delete plan.reminderOffsetMinutes;
  delete plan.practiceId;
  Object.assign(plan, draft, { revision: (plan.revision ?? 1) + 1 });
  return planItem(plan);
}
export async function recordPlanOutcome(ref, outcome) {
  const plan = [...plans.values()].find((item) => item.ref === ref);
  if (!plan) throw new Error("Plan unavailable");
  plan.outcome = outcome;
  plan.revision = (plan.revision ?? 1) + 1;
  return planItem(plan);
}
