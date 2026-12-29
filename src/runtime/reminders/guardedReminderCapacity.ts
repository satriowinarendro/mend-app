import type {
  CapacityCommand,
  CapacityDay,
} from "../../features/journal/types";
import { localClock } from "../../features/today/rules";
import { withProtectedDatabase } from "../../storage/database";
import { prepareCapacityCommand } from "../../storage/journalRepository";
import { reminderOpenBridge } from "./reminderOpenBridge";
import {
  resolveReminderGroupInQueue,
  type ReminderGroupTarget,
} from "./resolveReminderGroup";

type TransitionTarget = Extract<ReminderGroupTarget, { kind: "transition" }>;

/** A stale notification must not create a capacity event. */
export class ReminderUnavailableError extends Error {}

/**
 * Revalidate the native group and current source on the same queue as the
 * explicit capacity write. No SQLite transaction spans the native call.
 */
export function applyReminderCapacityCommand(
  generation: string,
  selected: Pick<TransitionTarget, "id" | "revision" | "trigger">,
  command: CapacityCommand,
): Promise<CapacityDay> {
  if (command.type !== "log")
    return Promise.reject(new ReminderUnavailableError());
  const apply = prepareCapacityCommand(command);
  return withProtectedDatabase(async (db) => {
    const members = await reminderOpenBridge.resolve(generation);
    const targets = await resolveReminderGroupInQueue(db, members);
    const current = localClock(new Date());
    if (
      command.day !== current.day ||
      command.zone !== current.zone ||
      !targets.some(
        (target) =>
          target.kind === "transition" &&
          target.id === selected.id &&
          target.revision === selected.revision &&
          target.trigger === selected.trigger,
      )
    )
      throw new ReminderUnavailableError();
    return apply(db);
  });
}
