// Browser-only services for the disposable journal fixture. Production uses
// the protected SQLite repository and native clock/UUID services.
import { localClock } from "../../src/features/today/rules";

export function createCapacityServices(fixture) {
  let failRead =
    new URLSearchParams(location.search).get("failCapacityRead") === "1";
  return {
    captureLog(id, level) {
      const now = new Date();
      const clock = localClock(now);
      return {
        id,
        type: "log",
        level,
        day: clock.day,
        zone: clock.zone,
        offsetMinutes: clock.offsetMinutes,
        recordedAt: now.getTime(),
      };
    },
    applyCapacity: (command) => fixture.applyCapacity(command),
    applyThought: (command) => fixture.apply(command),
    readEntry: async (day) => fixture.read(day),
    readEvents: async (day) => {
      if (failRead) {
        failRead = false;
        throw new Error("Synthetic capacity load failure");
      }
      return fixture.read(day)?.capacityEvents ?? [];
    },
  };
}
