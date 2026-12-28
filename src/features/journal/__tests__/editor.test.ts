import { JournalEditor } from "../editor";
import type { JournalBlock, JournalCommand, JournalDay } from "../types";

const day = "2026-12-22";
const zone = "UTC";
const start = Date.parse(day + "T10:00:00Z");

function textBlock(
  id: string,
  text: string,
  revision = 1,
): Extract<JournalBlock, { kind: "text" }> {
  return {
    id,
    kind: "text",
    text,
    position: 0,
    revision,
    createdAt: start,
    updatedAt: start,
  };
}

function entry(blocks: JournalBlock[], lastWritingAt = start): JournalDay {
  return {
    id: "note",
    day,
    zone,
    revision: 1,
    archived: false,
    lastWritingAt,
    capacityEvents: [],
    blocks,
  };
}

function fixture(initial: JournalDay | null = null) {
  let saved = initial;
  let count = 0;
  const receipts = new Set<string>();
  const apply = jest.fn(
    async (command: JournalCommand): Promise<JournalDay | null> => {
      if (receipts.has(command.id)) return saved;
      if (command.type === "appendText") {
        const blocks = [...(saved?.blocks ?? [])];
        const index = command.afterBlockId
          ? blocks.findIndex((block) => block.id === command.afterBlockId) + 1
          : blocks.length;
        const added: JournalBlock[] = [];
        if (command.marker) {
          added.push({
            ...textBlock(command.marker.id, command.marker.text),
            kind: "marker",
            text: command.marker.text,
          });
        }
        added.push(textBlock(command.blockId, command.text));
        blocks.splice(index, 0, ...added);
        saved = entry(blocks, Date.now());
      } else if (command.type === "updateText") {
        saved = entry(
          (saved?.blocks ?? []).map((block) =>
            block.id === command.blockId
              ? textBlock(block.id, command.text, block.revision + 1)
              : block,
          ),
          Date.now(),
        );
      }
      receipts.add(command.id);
      return saved;
    },
  );
  const editor = new JournalEditor({
    day,
    zone,
    entry: initial,
    applyCommand: apply,
    makeId: () => "id-" + ++count,
  });
  return { editor, apply, saved: () => saved };
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(start);
});
afterEach(() => jest.useRealTimers());

test("opening and leaving an empty journal writes nothing, including whitespace", async () => {
  const { editor, apply } = fixture();
  const input = editor.getSnapshot().blocks[0];
  editor.change(input.id, "text", "  \n");
  await jest.advanceTimersByTimeAsync(3000);
  expect(await editor.flush()).toBe(true);
  expect(apply).not.toHaveBeenCalled();
  editor.dispose();
});

test("debounces writing and saves edits made during an in-flight write", async () => {
  const { editor, apply, saved } = fixture();
  const input = editor.getSnapshot().blocks[0];
  let release!: () => void;
  const original = apply.getMockImplementation()!;
  apply.mockImplementationOnce(async (command) => {
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    return original(command);
  });
  editor.change(input.id, "text", "First");
  await jest.advanceTimersByTimeAsync(399);
  expect(apply).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  expect(editor.getSnapshot().status).toBe("saving");
  editor.change(input.id, "text", "First and second");
  release();
  await editor.flush();
  expect(apply).toHaveBeenCalledTimes(2);
  expect(saved()?.blocks[0]).toMatchObject({
    kind: "text",
    text: "First and second",
    revision: 2,
  });
  expect(editor.getSnapshot().status).toBe("clean");
  editor.dispose();
});

test("uncertain commit retains the original command ID and the latest draft for Retry", async () => {
  const { editor, apply, saved } = fixture();
  const original = apply.getMockImplementation()!;
  apply.mockImplementationOnce(async (command) => {
    await original(command);
    throw new Error("connection lost after commit");
  });
  const input = editor.getSnapshot().blocks[0];
  editor.change(input.id, "text", "Draft");
  expect(await editor.flush()).toBe(false);
  expect(editor.getSnapshot().status).toBe("failed");
  editor.change(input.id, "text", "Draft continued");
  expect(await editor.retry()).toBe(true);
  const commands = apply.mock.calls.map(([command]) => command);
  expect(commands[0]).toEqual(commands[1]);
  expect(commands[2].type).toBe("updateText");
  expect(saved()?.blocks).toHaveLength(1);
  expect(saved()?.blocks[0]).toMatchObject({ text: "Draft continued" });
  editor.dispose();
});

test("a long gap adds an atomic marker only on resumed writing", async () => {
  const initial = entry([textBlock("old", "Earlier writing")]);
  jest.setSystemTime(start + 4 * 60 * 60 * 1000);
  const { editor, apply, saved } = fixture(initial);
  expect(await editor.flush()).toBe(true);
  expect(apply).not.toHaveBeenCalled();
  const blocks = editor.getSnapshot().blocks;
  expect(blocks).toHaveLength(2);
  editor.change(blocks[1].id, "text", "Later writing");
  expect(await editor.flush()).toBe(true);
  expect(apply).toHaveBeenCalledTimes(1);
  expect(apply.mock.calls[0][0]).toMatchObject({
    type: "appendText",
    afterBlockId: "old",
    text: "Later writing",
    marker: { text: expect.any(String) },
  });
  expect(saved()?.blocks.map((block) => block.kind)).toEqual([
    "text",
    "marker",
    "text",
  ]);
  editor.dispose();
});

test("a mounted editor splits appended writing after a long gap and keeps earlier edits possible", async () => {
  const initial = entry([textBlock("old", "Earlier")]);
  const { editor, apply, saved } = fixture(initial);
  jest.setSystemTime(start + 4 * 60 * 60 * 1000);
  const target = editor.change("old", "text", "Earlier later");
  expect(target).not.toBe("old");
  expect(await editor.flush()).toBe(true);
  expect(saved()?.blocks.map((block) => block.kind)).toEqual([
    "text",
    "marker",
    "text",
  ]);
  expect(apply.mock.calls[0][0]).toMatchObject({
    type: "appendText",
    text: " later",
  });
  editor.change("old", "text", "Edited earlier");
  expect(await editor.flush()).toBe(true);
  expect(saved()?.blocks[0]).toMatchObject({ text: "Edited earlier" });
  expect(saved()?.blocks).toHaveLength(3);
  editor.dispose();
});

test("a conflicting update keeps the draft until explicitly resolved", async () => {
  const initial = entry([textBlock("old", "Original")]);
  const current = entry([textBlock("old", "Changed elsewhere", 2)]);
  const { editor, apply, saved } = fixture(initial);
  apply.mockRejectedValueOnce(
    Object.assign(new Error("conflict"), { name: "JournalConflict", current }),
  );
  editor.change("old", "text", "My draft");
  expect(await editor.flush()).toBe(false);
  expect(editor.getSnapshot().status).toBe("conflict");
  expect(editor.getSnapshot().blocks[0]).toMatchObject({ text: "My draft" });
  expect(await editor.retry()).toBe(false);
  editor.resolveConflict(false);
  expect(editor.getSnapshot().blocks[0]).toMatchObject({
    text: "Changed elsewhere",
  });
  expect(saved()).toEqual(initial);
  editor.dispose();
});

test("saving one block never silently rebases another pending draft onto an external edit", async () => {
  const initial = entry([textBlock("a", "A"), textBlock("b", "B")]);
  const { editor, apply } = fixture(initial);
  const original = apply.getMockImplementation()!;
  apply.mockImplementationOnce(async (command) => {
    const saved = await original(command);
    return {
      ...saved!,
      blocks: saved!.blocks.map((block) =>
        block.id === "b" ? textBlock("b", "External B", 2) : block,
      ),
    };
  });
  editor.change("a", "text", "Local A");
  editor.change("b", "text", "Local B");
  expect(await editor.flush()).toBe(false);
  expect(apply).toHaveBeenCalledTimes(1);
  expect(editor.getSnapshot().failure).toMatchObject({
    kind: "conflict",
    blockId: "b",
  });
  expect(editor.getSnapshot().blocks[1]).toMatchObject({ text: "Local B" });
  editor.resolveConflict(false);
  expect(editor.getSnapshot().blocks[1]).toMatchObject({ text: "External B" });
  editor.dispose();
});

test("resolving a text conflict does not rebase a pending answer action", async () => {
  const answer: Extract<JournalBlock, { kind: "answer" }> = {
    id: "answer",
    kind: "answer",
    position: 1,
    revision: 1,
    createdAt: start,
    updatedAt: start,
    answeredAt: start,
    answer: {
      practiceId: "decisions.01",
      questionVersion: 1,
      question: "Question",
      answerKey: "a",
      answerLabel: "A",
    },
  };
  const initial = entry([textBlock("a", "A"), answer]);
  const current = entry([
    textBlock("a", "External A", 2),
    { ...answer, revision: 2 },
  ]);
  const { editor, apply } = fixture(initial);
  const conflict = Object.assign(new Error("conflict"), {
    name: "JournalConflict",
    current,
  });
  apply
    .mockRejectedValueOnce(conflict)
    .mockRejectedValueOnce(conflict)
    .mockResolvedValueOnce({
      ...current,
      blocks: [
        current.blocks[0],
        {
          ...answer,
          revision: 3,
          answer: { ...answer.answer, answerKey: "b", answerLabel: "B" },
        },
      ],
    });
  let changed = false;
  const unsubscribe = editor.subscribe(() => {
    if (!changed && editor.getSnapshot().status === "saving") {
      changed = true;
      editor.change("a", "text", "Local A");
    }
  });
  const command: JournalCommand = {
    id: "action",
    day,
    zone,
    type: "setAnswer",
    blockId: "answer",
    answer: { ...answer.answer, answerKey: "b", answerLabel: "B" },
    expectedRevision: 1,
  };
  expect(await editor.commit(command)).toBe(false);
  expect(editor.getSnapshot().failure).toMatchObject({
    kind: "conflict",
    blockId: "a",
  });
  editor.resolveConflict(false);
  expect(await editor.flush()).toBe(false);
  expect(apply.mock.calls[1][0]).toEqual(command);
  editor.resolveConflict(true);
  expect(await editor.flush()).toBe(true);
  expect(apply.mock.calls[2][0]).toMatchObject({
    type: "setAnswer",
    expectedRevision: 2,
  });
  unsubscribe();
  editor.dispose();
});
