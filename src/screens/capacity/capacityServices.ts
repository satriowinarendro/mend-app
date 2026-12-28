import type {
  CapacityCommand,
  CapacityEvent,
  CapacityLevel,
  JournalCommand,
  JournalDay,
} from "../../features/journal/types";

export type CapacityLogCommand = Extract<CapacityCommand, { type: "log" }>;
export type CapacityResult = Pick<JournalDay, "day" | "capacityEvents">;

export interface CapacityServices {
  captureLog: (id: string, level: CapacityLevel) => CapacityLogCommand;
  applyCapacity: (command: CapacityCommand) => Promise<CapacityResult | null>;
  applyThought: (command: JournalCommand) => Promise<JournalDay | null>;
  readEvents: (day: string) => Promise<CapacityEvent[]>;
  readEntry: (day: string) => Promise<JournalDay | null>;
}
