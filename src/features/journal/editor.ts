import type { JournalBlock, JournalCommand, JournalDay } from "./types";

type TextBlock = Extract<JournalBlock, { kind: "text" | "prompt" | "marker" }>;
type TextKind = TextBlock["kind"];
type Failure =
  | { kind: "error" }
  | {
      kind: "conflict";
      current: JournalDay | null;
      blockId: string | null;
      committed?: boolean;
    };
type Virtual = { id: string; afterId: string | null; marker: boolean };
type Change = { text: string; kind: TextKind; revision: number | null };
type Task = { command: JournalCommand; blockId?: string; text?: string };

export interface JournalEditorSnapshot {
  blocks: JournalBlock[];
  status: "clean" | "dirty" | "saving" | "failed" | "conflict";
  failure: Failure | null;
}

export interface JournalEditorOptions {
  day: string;
  zone: string;
  entry: JournalDay | null;
  applyCommand: (command: JournalCommand) => Promise<JournalDay | null>;
  makeId: () => string;
  now?: () => number;
  onCommitted?: (entry: JournalDay | null) => void;
}

const MARKER_GAP = 4 * 60 * 60 * 1000;

// Durable blocks and unsaved input are kept separately. A failed command keeps
// its ID until the outcome is known, including after an uncertain commit.
export class JournalEditor {
  private entry: JournalDay | null;
  private readonly options: JournalEditorOptions;
  private readonly now: () => number;
  private readonly listeners = new Set<() => void>();
  private readonly values = new Map<string, Change>();
  private readonly virtuals: Virtual[] = [];
  private task: Task | null = null;
  private action: JournalCommand | null = null;
  private failure: Failure | null = null;
  private running: Promise<boolean> | null = null;
  private idle: ReturnType<typeof setTimeout> | undefined;
  private maximum: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;
  private snapshot: JournalEditorSnapshot;

  constructor(options: JournalEditorOptions) {
    this.options = options;
    this.entry = options.entry;
    this.now = options.now ?? Date.now;
    this.ensureInputs(true);
    this.snapshot = this.buildSnapshot();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.snapshot;

  sync(entry: JournalDay | null) {
    if (this.disposed || this.running || this.hasUnsaved() || this.failure)
      return;
    if (
      entry?.id === this.entry?.id &&
      entry?.revision === this.entry?.revision
    )
      return;
    this.entry = entry;
    this.values.clear();
    this.virtuals.length = 0;
    this.ensureInputs(true);
    this.publish();
  }

  private ensureTail(checkGap = false) {
    const blocks = this.entry?.blocks ?? [];
    const last = blocks[blocks.length - 1];
    const gap =
      checkGap &&
      this.entry?.lastWritingAt != null &&
      this.now() - this.entry.lastWritingAt >= MARKER_GAP;
    const existing = this.virtuals.find(
      (item) => item.afterId === (last?.id ?? null),
    );
    if (existing) {
      if (gap) existing.marker = true;
      return;
    }
    if (!last || last.kind !== "text" || gap) {
      this.virtuals.push({
        id: this.options.makeId(),
        afterId: last?.id ?? null,
        marker: !!gap,
      });
    }
  }

  private ensureInputs(checkGap = false) {
    const blocks = this.entry?.blocks ?? [];
    for (let index = 0; index < blocks.length; index++) {
      const block = blocks[index];
      if (
        block.kind === "prompt" &&
        blocks[index + 1]?.kind !== "text" &&
        !this.virtuals.some((item) => item.afterId === block.id)
      ) {
        this.virtuals.push({
          id: this.options.makeId(),
          afterId: block.id,
          marker: false,
        });
      }
    }
    this.ensureTail(checkGap);
  }

  private buildSnapshot(): JournalEditorSnapshot {
    const blocks: JournalBlock[] = [];
    const base = this.entry?.blocks ?? [];
    const addVirtuals = (afterId: string | null) => {
      for (const item of this.virtuals.filter((v) => v.afterId === afterId)) {
        const change = this.values.get(item.id);
        blocks.push({
          id: item.id,
          kind: "text",
          text: change?.text ?? "",
          position: blocks.length,
          revision: 0,
          createdAt: 0,
          updatedAt: 0,
        });
      }
    };
    addVirtuals(null);
    for (const block of base) {
      const change = this.values.get(block.id);
      blocks.push(
        change && block.kind !== "answer"
          ? { ...block, text: change.text }
          : block,
      );
      addVirtuals(block.id);
    }
    return {
      blocks,
      status: this.failure
        ? this.failure.kind === "conflict"
          ? "conflict"
          : "failed"
        : this.running
          ? "saving"
          : this.hasUnsaved()
            ? "dirty"
            : "clean",
      failure: this.failure,
    };
  }

  private publish() {
    if (this.disposed) return;
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) listener();
  }

  private block(id: string) {
    return this.entry?.blocks.find((block) => block.id === id);
  }

  private isDirty(id: string, change: Change) {
    const block = this.block(id);
    return block && block.kind !== "answer"
      ? block.text !== (change.text.trim() ? change.text : "")
      : !!change.text.trim();
  }

  // Called on foreground after the background flush, without writing anything.
  resume = () => {
    if (this.disposed || this.hasUnsaved() || this.failure) return;
    this.ensureInputs(true);
    this.publish();
  };

  hasUnsaved = () =>
    !!this.task ||
    !!this.action ||
    [...this.values].some(([id, change]) => this.isDirty(id, change));

  change(id: string, kind: TextKind, text: string): string {
    if (this.disposed) return id;
    const last = this.entry?.blocks[this.entry.blocks.length - 1];
    if (
      kind === "text" &&
      last?.id === id &&
      last.kind === "text" &&
      !this.hasUnsaved() &&
      this.entry?.lastWritingAt != null &&
      this.now() - this.entry.lastWritingAt >= MARKER_GAP &&
      text.startsWith(last.text) &&
      text.length > last.text.length
    ) {
      this.ensureTail(true);
      const tail = this.virtuals.find((item) => item.afterId === id);
      if (tail) {
        this.values.set(tail.id, {
          kind: "text",
          text: text.slice(last.text.length),
          revision: null,
        });
        this.scheduleChange();
        return tail.id;
      }
    }
    const prior = this.values.get(id);
    const block = this.block(id);
    this.values.set(id, {
      kind,
      text,
      revision: prior ? prior.revision : (block?.revision ?? null),
    });
    this.scheduleChange();
    return id;
  }

  private scheduleChange() {
    this.publish();
    if (this.failure || !this.hasUnsaved()) {
      this.clearTimers();
      return;
    }
    if (this.idle) clearTimeout(this.idle);
    this.idle = setTimeout(() => void this.flush(), 400);
    if (!this.maximum) this.maximum = setTimeout(() => void this.flush(), 2000);
  }

  private clearTimers() {
    if (this.idle) clearTimeout(this.idle);
    if (this.maximum) clearTimeout(this.maximum);
    this.idle = undefined;
    this.maximum = undefined;
  }

  private nextTask(): Task | null {
    for (const [blockId, change] of this.values) {
      if (!this.isDirty(blockId, change)) continue;
      const block = this.block(blockId);
      if (
        change.revision !== null &&
        (!block || block.revision !== change.revision)
      ) {
        this.failure = { kind: "conflict", current: this.entry, blockId };
        return null;
      }
      const base = {
        id: this.options.makeId(),
        day: this.options.day,
        zone: this.options.zone,
      };
      if (block && block.kind !== "answer") {
        const type =
          block.kind === "text"
            ? "updateText"
            : block.kind === "prompt"
              ? "updatePrompt"
              : "updateMarker";
        return {
          command: {
            ...base,
            type,
            blockId,
            text: change.text,
            expectedRevision: block.revision,
          },
          blockId,
          text: change.text,
        };
      }
      const virtual = this.virtuals.find((item) => item.id === blockId);
      if (!virtual) {
        // A changed block may have disappeared in a concurrent result.
        this.failure = { kind: "conflict", current: this.entry, blockId };
        return null;
      }
      const marker = virtual.marker
        ? {
            id: this.options.makeId(),
            text: new Date(this.now()).toLocaleTimeString(undefined, {
              hour: "numeric",
              minute: "2-digit",
            }),
          }
        : undefined;
      return {
        command: {
          ...base,
          type: "appendText",
          blockId,
          text: change.text,
          ...(virtual.afterId ? { afterBlockId: virtual.afterId } : {}),
          ...(marker ? { marker } : {}),
        },
        blockId,
        text: change.text,
      };
    }
    return this.action ? { command: this.action } : null;
  }

  private async drain(): Promise<boolean> {
    while (!this.disposed && !this.failure) {
      const task = this.task ?? this.nextTask();
      if (!task) return !this.failure;
      this.task = task;
      try {
        const result = await this.options.applyCommand(task.command);
        if (this.disposed) return false;
        // A retry can return a newer snapshot after the original command
        // committed. Preserve the draft if its block was subsequently changed
        // or removed, even when the command receipt exists.
        if (task.blockId) {
          const saved = result?.blocks.find(
            (block) => block.id === task.blockId,
          );
          const expected = task.text?.trim() ? task.text : "";
          if (!saved || saved.kind === "answer" || saved.text !== expected) {
            this.failure = {
              kind: "conflict",
              current: result,
              blockId: task.blockId,
              committed: true,
            };
            this.publish();
            return false;
          }
        } else if (
          this.action?.id === task.command.id &&
          !this.actionApplied(task.command, result)
        ) {
          const command = task.command;
          const blockId =
            command.type === "setAnswer"
              ? (result?.blocks.find(
                  (b) =>
                    b.kind === "answer" &&
                    b.answer.practiceId === command.answer.practiceId,
                )?.id ?? null)
              : "blockId" in command
                ? command.blockId
                : null;
          this.failure = {
            kind: "conflict",
            current: result,
            blockId,
            committed: true,
          };
          this.publish();
          return false;
        }
        this.entry = result;
        for (const [id, change] of this.values) {
          const saved = this.block(id);
          if (
            saved &&
            saved.kind !== "answer" &&
            saved.text === (change.text.trim() ? change.text : "")
          )
            change.revision = saved.revision;
        }
        this.task = null;
        if (this.action?.id === task.command.id) {
          this.action = null;
          // Remove empty placeholders whose anchors may have changed.
          for (let index = this.virtuals.length - 1; index >= 0; index--) {
            const virtual = this.virtuals[index];
            if (!this.values.has(virtual.id)) this.virtuals.splice(index, 1);
          }
          this.ensureInputs();
        }
        if (task.blockId) {
          const index = this.virtuals.findIndex(
            (item) => item.id === task.blockId,
          );
          if (index >= 0) this.virtuals.splice(index, 1);
          const change = this.values.get(task.blockId);
          const saved = result?.blocks.find(
            (block) => block.id === task.blockId,
          );
          if (change && change.text === task.text)
            this.values.delete(task.blockId);
          else if (change && saved) change.revision = saved.revision;
        }
        this.options.onCommitted?.(result);
        this.publish();
      } catch (error) {
        const conflict = error as {
          name?: string;
          current?: JournalDay | null;
        };
        const actionBlockId =
          task.command.type === "setAnswer"
            ? (conflict?.current?.blocks.find(
                (b) =>
                  b.kind === "answer" &&
                  b.answer.practiceId ===
                    (
                      task.command as Extract<
                        JournalCommand,
                        { type: "setAnswer" }
                      >
                    ).answer.practiceId,
              )?.id ?? null)
            : task.command.type === "removeAnswer" ||
                task.command.type === "removeBlock"
              ? task.command.blockId
              : null;
        this.failure =
          conflict?.name === "JournalConflict"
            ? {
                kind: "conflict",
                current: conflict.current ?? null,
                blockId: task.blockId ?? actionBlockId,
              }
            : { kind: "error" };
        this.publish();
        return false;
      }
    }
    return false;
  }

  private actionApplied(
    command: JournalCommand,
    result: JournalDay | null,
  ): boolean {
    const blocks = result?.blocks ?? [];
    switch (command.type) {
      case "appendPrompt":
        return blocks.some(
          (b) =>
            b.id === command.blockId &&
            b.kind === "prompt" &&
            b.text === command.prompt.text,
        );
      case "appendTemplate":
        return command.blocks.every((item) =>
          blocks.some(
            (b) =>
              b.id === item.blockId &&
              b.kind === "prompt" &&
              b.text === item.prompt.text,
          ),
        );
      case "setAnswer":
        return blocks.some(
          (b) =>
            b.kind === "answer" &&
            b.answer.practiceId === command.answer.practiceId &&
            b.answer.questionVersion === command.answer.questionVersion &&
            b.answer.question === command.answer.question &&
            b.answer.answerKey === command.answer.answerKey &&
            b.answer.answerLabel === command.answer.answerLabel,
        );
      case "removeAnswer":
      case "removeBlock":
        return !blocks.some((b) => b.id === command.blockId);
      case "archive":
        return !!result?.archived;
      case "restore":
        return !!result && !result.archived;
      default:
        return true;
    }
  }

  flush = (): Promise<boolean> => {
    this.clearTimers();
    if (this.disposed || this.failure) return Promise.resolve(false);
    if (this.running) return this.running;
    if (!this.hasUnsaved()) return Promise.resolve(true);
    const run = Promise.resolve()
      .then(() => this.drain())
      .finally(() => {
        this.running = null;
        this.clearTimers();
        if (!this.failure && this.hasUnsaved() && !this.disposed) {
          this.idle = setTimeout(() => void this.flush(), 400);
          this.maximum = setTimeout(() => void this.flush(), 2000);
        }
        this.publish();
      });
    this.running = run;
    this.publish();
    return run;
  };

  async commit(command: JournalCommand): Promise<boolean> {
    if (!(await this.flush()) || this.disposed || this.action || this.task)
      return false;
    this.action = command;
    return this.flush();
  }

  retry = (): Promise<boolean> => {
    if (this.failure?.kind === "conflict") return Promise.resolve(false);
    this.failure = null;
    this.publish();
    return this.flush();
  };

  // Conflicts require a deliberate choice. Missing targets and anchors may
  // only become new writing after this explicit confirmation.
  resolveConflict(keepDraft: boolean) {
    if (this.failure?.kind !== "conflict") return;
    const { current, blockId, committed } = this.failure;
    const actionConflict =
      !!this.action && this.task?.command.id === this.action.id;
    if (current?.archived && keepDraft) return;
    this.entry = current;
    if (!keepDraft && blockId && !actionConflict) this.values.delete(blockId);
    if (keepDraft && blockId && !actionConflict) {
      const change = this.values.get(blockId);
      const virtual = this.virtuals.find((item) => item.id === blockId);
      const target = this.block(blockId);
      if (change && !target && (!virtual || committed)) {
        this.values.delete(blockId);
        if (virtual) this.virtuals.splice(this.virtuals.indexOf(virtual), 1);
        const id = this.options.makeId();
        const tail = current?.blocks[current.blocks.length - 1];
        this.virtuals.push({ id, afterId: tail?.id ?? null, marker: false });
        this.values.set(id, {
          kind: "text",
          text: change.text,
          revision: null,
        });
      } else if (change && target) {
        change.revision = target.revision;
        if (virtual) this.virtuals.splice(this.virtuals.indexOf(virtual), 1);
      } else if (virtual && virtual.afterId && !this.block(virtual.afterId)) {
        const tail = current?.blocks[current.blocks.length - 1];
        virtual.afterId = tail?.id ?? null;
        virtual.marker = false;
      }
    }
    if (this.action && actionConflict) {
      if (!keepDraft) this.action = null;
      else {
        const action = this.action;
        const base = { ...action, id: this.options.makeId() };
        if (action.type === "setAnswer") {
          const match = current?.blocks.find(
            (b) =>
              b.kind === "answer" &&
              b.answer.practiceId === action.answer.practiceId,
          );
          this.action = {
            ...base,
            type: "setAnswer",
            answer: action.answer,
            blockId: match?.id ?? this.options.makeId(),
            expectedRevision: match?.revision ?? null,
          };
        } else if (
          action.type === "removeAnswer" ||
          action.type === "removeBlock"
        ) {
          const match = current?.blocks.find((b) => b.id === action.blockId);
          this.action = match
            ? { ...action, id: base.id, expectedRevision: match.revision }
            : null;
        } else if (action.type === "archive" || action.type === "restore") {
          this.action = current
            ? { ...action, id: base.id, expectedRevision: current.revision }
            : null;
        } else if (committed && action.type === "appendPrompt") {
          this.action = {
            ...action,
            id: base.id,
            blockId: this.options.makeId(),
          };
        } else if (committed && action.type === "appendTemplate") {
          this.action = {
            ...action,
            id: base.id,
            blocks: action.blocks
              .filter(
                (item) =>
                  !current?.blocks.some(
                    (b) =>
                      b.id === item.blockId &&
                      b.kind === "prompt" &&
                      b.text === item.prompt.text,
                  ),
              )
              .map((item) => ({ ...item, blockId: this.options.makeId() })),
          };
        } else this.action = { ...action, id: base.id };
      }
    }
    this.task = null;
    this.failure = null;
    for (let index = this.virtuals.length - 1; index >= 0; index--) {
      const virtual = this.virtuals[index];
      if (virtual.afterId && !this.block(virtual.afterId)) {
        if (this.values.get(virtual.id)?.text.trim()) {
          const tail = current?.blocks[current.blocks.length - 1];
          virtual.afterId = tail?.id ?? null;
          virtual.marker = false;
        } else this.virtuals.splice(index, 1);
      }
    }
    this.ensureInputs();
    this.publish();
  }

  discard = () => {
    if (this.running) return;
    this.clearTimers();
    if (this.failure?.kind === "conflict") this.entry = this.failure.current;
    this.values.clear();
    this.virtuals.length = 0;
    this.task = null;
    this.action = null;
    this.failure = null;
    this.ensureInputs();
    this.publish();
  };

  getEntry = () => this.entry;

  dispose() {
    this.disposed = true;
    this.clearTimers();
    this.listeners.clear();
    this.values.clear();
    this.virtuals.length = 0;
  }
}
