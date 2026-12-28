// Disposable browser data. The real repository is covered by SQLite host tests.
export function createJournalFixture({
  day,
  now,
  failFirst = false,
  failCapacity = false,
  seeded = false,
  capacitySeed = false,
}) {
  const days = new Map();
  const receipts = new Set();
  let sequence = 0;
  let fail = failFirst;
  let failLog = failCapacity;
  const makeId = () => "browser-" + ++sequence;
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const block = (id, kind, data) => ({
    id,
    kind,
    ...data,
    position: 0,
    revision: 1,
    createdAt: now.getTime(),
    updatedAt: now.getTime(),
  });
  function offset(value, count) {
    const date = new Date(value + "T12:00:00Z");
    date.setUTCDate(date.getUTCDate() + count);
    return date.toISOString().slice(0, 10);
  }
  if (seeded) {
    const previous = offset(day, -2);
    days.set(previous, {
      id: makeId(),
      day: previous,
      zone: "UTC",
      revision: 1,
      archived: false,
      lastWritingAt: now.getTime() - 86400000,
      capacityEvents: [],
      blocks: [
        block(makeId(), "text", { text: "An earlier synthetic entry." }),
      ],
    });
    days.set(day, {
      id: makeId(),
      day,
      zone: "UTC",
      revision: 1,
      archived: false,
      lastWritingAt: now.getTime() - 5 * 3600000,
      capacityEvents: [],
      blocks: [
        block(makeId(), "text", { text: "A synthetic opening paragraph." }),
      ],
    });
  }
  if (capacitySeed) {
    const levels = ["plenty", "enough", "low", "drained"];
    const seed = (date, times) => {
      const events = times.map(([time, level]) => ({
        id: makeId(),
        level,
        day: date,
        zone: "UTC",
        offsetMinutes: 0,
        recordedAt: new Date(date + "T" + time + ":00Z").getTime(),
        revision: 1,
      }));
      days.set(date, {
        id: makeId(),
        day: date,
        zone: "UTC",
        revision: 1,
        archived: false,
        lastWritingAt: null,
        blocks: [],
        capacityEvents: events,
      });
    };
    seed(day, [["08:20", "enough"]]);
    seed(offset(day, -1), [
      ["08:20", "enough"],
      ["12:30", "low"],
      ["18:05", "low"],
      ["18:06", "drained"],
    ]);
    seed(
      offset(day, -2),
      Array.from({ length: 7 }, (_, i) => [
        String(8 + i).padStart(2, "0") + ":20",
        levels[i % 4],
      ]),
    );
    seed(
      offset(day, -3),
      Array.from({ length: 20 }, (_, i) => [
        String(6 + Math.floor(i / 2)).padStart(2, "0") +
          ":" +
          (i % 2 ? "45" : "15"),
        levels[i % 4],
      ]),
    );
  }
  const read = (date) => clone(days.get(date) ?? null);
  const neighbors = (date) => {
    const keys = [...days.keys()].sort();
    return {
      previous: keys.filter((key) => key < date).at(-1) ?? null,
      next: keys.find((key) => key > date) ?? null,
    };
  };
  async function apply(command) {
    if (fail) {
      fail = false;
      throw new Error("Synthetic local save failure");
    }
    if (receipts.has(command.id)) return read(command.day);
    const existing = read(command.day);
    const note = existing ?? {
      id: makeId(),
      day: command.day,
      zone: command.zone,
      revision: 1,
      archived: false,
      lastWritingAt: null,
      blocks: [],
      capacityEvents: [],
    };
    const indexOf = (id) => note.blocks.findIndex((item) => item.id === id);
    function update(id, text) {
      const index = indexOf(id);
      if (index < 0) throw new Error("Missing synthetic block");
      note.blocks[index] = {
        ...note.blocks[index],
        text,
        revision: note.blocks[index].revision + 1,
      };
    }
    switch (command.type) {
      case "appendText": {
        const index = command.afterBlockId
          ? indexOf(command.afterBlockId) + 1
          : note.blocks.length;
        const additions = [];
        if (command.marker)
          additions.push(
            block(command.marker.id, "marker", { text: command.marker.text }),
          );
        additions.push(block(command.blockId, "text", { text: command.text }));
        note.blocks.splice(index, 0, ...additions);
        note.lastWritingAt = now.getTime();
        break;
      }
      case "updateText":
      case "updatePrompt":
      case "updateMarker":
        update(command.blockId, command.text);
        if (command.type === "updateText") note.lastWritingAt = now.getTime();
        break;
      case "appendPrompt":
        note.blocks.push(
          block(command.blockId, "prompt", {
            text: command.prompt.text,
            promptId: command.prompt.id,
            templateId: command.prompt.templateId ?? null,
          }),
        );
        break;
      case "appendTemplate":
        for (const item of command.blocks)
          note.blocks.push(
            block(item.blockId, "prompt", {
              text: item.prompt.text,
              promptId: item.prompt.id,
              templateId: item.prompt.templateId ?? null,
            }),
          );
        break;
      case "setAnswer": {
        const index = note.blocks.findIndex(
          (item) =>
            item.kind === "answer" &&
            item.answer.practiceId === command.answer.practiceId,
        );
        if (index < 0)
          note.blocks.push(
            block(command.blockId, "answer", {
              answer: command.answer,
              answeredAt: now.getTime(),
            }),
          );
        else
          note.blocks[index] = {
            ...note.blocks[index],
            answer: command.answer,
            revision: note.blocks[index].revision + 1,
          };
        break;
      }
      case "removeBlock":
        note.blocks = note.blocks.filter((item) => item.id !== command.blockId);
        break;
      case "removeAnswer":
        note.blocks = note.blocks.filter(
          (item) =>
            item.kind !== "answer" ||
            item.answer.practiceId !== command.practiceId,
        );
        break;
      case "archive":
      case "restore":
        note.archived = command.type === "archive";
        break;
      default:
        throw new Error("Unsupported synthetic journal command");
    }
    note.blocks = note.blocks.map((item, position) => ({ ...item, position }));
    note.revision++;
    days.set(command.day, note);
    receipts.add(command.id);
    return read(command.day);
  }
  async function applyCapacity(command) {
    if (failLog) {
      failLog = false;
      throw new Error("Synthetic capacity save failure");
    }
    if (receipts.has(command.id)) {
      return {
        day: command.day,
        capacityEvents: read(command.day)?.capacityEvents ?? [],
      };
    }
    const note = read(command.day) ?? {
      id: makeId(),
      day: command.day,
      zone: command.zone,
      revision: 1,
      archived: false,
      lastWritingAt: null,
      blocks: [],
      capacityEvents: [],
    };
    if (command.type === "log") {
      note.capacityEvents.push({
        id: command.id,
        level: command.level,
        recordedAt: command.recordedAt,
        day: command.day,
        zone: command.zone,
        offsetMinutes: command.offsetMinutes,
        revision: 1,
      });
    } else {
      const index = note.capacityEvents.findIndex(
        (item) => item.id === command.eventId,
      );
      if (
        index < 0 ||
        note.capacityEvents[index].revision !== command.expectedRevision
      ) {
        const error = new Error("Synthetic journal conflict");
        error.name = "JournalConflict";
        throw error;
      }
      if (command.type === "remove") note.capacityEvents.splice(index, 1);
      else if (note.capacityEvents[index].level !== command.level) {
        note.capacityEvents[index] = {
          ...note.capacityEvents[index],
          level: command.level,
          revision: note.capacityEvents[index].revision + 1,
        };
      }
    }
    note.capacityEvents.sort(
      (a, b) => a.recordedAt - b.recordedAt || a.id.localeCompare(b.id),
    );
    note.revision++;
    days.set(command.day, note);
    receipts.add(command.id);
    return { day: command.day, capacityEvents: clone(note.capacityEvents) };
  }
  return {
    makeId,
    applyCapacity,
    read,
    neighbors,
    apply,
    offset,
    list: () =>
      [...days.keys()]
        .filter((key) => {
          const note = days.get(key);
          return (
            note.capacityEvents.length ||
            note.blocks.some(
              (item) =>
                item.kind === "answer" ||
                ((item.kind === "text" || item.kind === "prompt") &&
                  item.text.trim()),
            )
          );
        })
        .sort()
        .reverse(),
    reserve: (() => {
      const reserved = new Set();
      return async (date) => {
        if (reserved.has(date)) return false;
        reserved.add(date);
        return true;
      };
    })(),
  };
}
