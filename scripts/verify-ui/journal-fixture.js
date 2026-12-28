// Disposable browser data. The real repository is covered by SQLite host tests.
export function createJournalFixture({
  day,
  now,
  failFirst = false,
  seeded = false,
}) {
  const days = new Map();
  const receipts = new Set();
  let sequence = 0;
  let fail = failFirst;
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
      blocks: [
        block(makeId(), "text", { text: "A synthetic opening paragraph." }),
      ],
    });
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
  return {
    makeId,
    read,
    neighbors,
    apply,
    offset,
    list: () => [...days.keys()].sort().reverse(),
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
