import type { CapacityServices } from "../screens/capacity/capacityServices";
import {
  applyCapacityCommand,
  applyJournalCommand,
  captureCapacityLog,
  readCapacityEvents,
  readJournal,
} from "../storage/journalRepository";

export const capacityServices: CapacityServices = {
  captureLog: captureCapacityLog,
  applyCapacity: applyCapacityCommand,
  applyThought: applyJournalCommand,
  readEvents: readCapacityEvents,
  readEntry: readJournal,
};
