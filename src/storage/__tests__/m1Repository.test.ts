import { withProtectedDatabase } from "../database";
import { migrateDatabase } from "../migrations";
import { applyM1Command, readM1State } from "../m1Repository";
import { todayCue } from "../../features/today/rules";
import { createTestDatabase } from "./sqliteTestAdapter";

jest.mock("../database", () => ({ withProtectedDatabase: jest.fn() }));
jest.mock("expo-crypto", () => {
  let next = 0;
  return { randomUUID: () => `fixture-period-${++next}` };
});

let fixture: ReturnType<typeof createTestDatabase>;

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 23, 12, 0));
  fixture = createTestDatabase();
  await migrateDatabase(fixture.db, true);
  jest
    .mocked(withProtectedDatabase)
    .mockImplementation((operation) => operation(fixture.db));
});

afterEach(() => {
  fixture.close();
  jest.useRealTimers();
});

it("F01 skips optional setup without creating practices or a cue", async () => {
  const state = await applyM1Command({ type: "completeSetup" });
  expect(state.setupComplete).toBe(true);
  expect(state.activeIds).toEqual([]);
  expect(todayCue(state, new Date())).toBeNull();
});

it("F02 commits initial discovery with selection and requires confirmation to reorder", async () => {
  const ids = ["decisions.01", "reliable.02"];
  const state = await applyM1Command({
    type: "setPractices",
    ids,
    expectedActiveIds: [],
    confirmed: false,
    discovery: ["trust"],
  });
  expect(state.setupComplete).toBe(true);
  expect(state.discovery).toEqual(["trust"]);
  await expect(
    applyM1Command({
      type: "setPractices",
      ids: [...ids].reverse(),
      expectedActiveIds: ids,
      confirmed: false,
    }),
  ).rejects.toThrow("confirmation");
  expect((await readM1State()).activeIds).toEqual(ids);
});

it("rolls back a command if its result cannot be read", async () => {
  fixture.failRead("SELECT setup_complete");
  await expect(applyM1Command({ type: "completeSetup" })).rejects.toThrow(
    "Injected read failure",
  );
  expect(
    fixture.native.prepare("SELECT setup_complete FROM preferences").get(),
  ).toMatchObject({ setup_complete: 0 });
});

it("F02 / D09 requires a confirmed replacement and preserves independent periods", async () => {
  const first = ["decisions.01", "listen.01", "reliable.02"];
  let state = await applyM1Command({
    type: "setPractices",
    ids: first,
    expectedActiveIds: [],
    confirmed: false,
  });
  expect(state.setupComplete).toBe(true);
  expect(state.activeIds).toEqual(first);
  jest.setSystemTime(new Date(Date.now() + 1000));
  await expect(
    applyM1Command({
      type: "setPractices",
      ids: [...first, "presence.01"],
      expectedActiveIds: first,
      confirmed: true,
    }),
  ).rejects.toThrow("Invalid practice slots");
  const replacement = ["decisions.01", "presence.01", "reliable.02"];
  await expect(
    applyM1Command({
      type: "setPractices",
      ids: replacement,
      expectedActiveIds: first,
      confirmed: false,
    }),
  ).rejects.toThrow("confirmation");
  state = await applyM1Command({
    type: "setPractices",
    ids: replacement,
    expectedActiveIds: first,
    confirmed: true,
  });
  expect(state.savedIds).toContain("listen.01");
  await expect(
    applyM1Command({
      type: "setPractices",
      ids: first,
      expectedActiveIds: first,
      confirmed: true,
    }),
  ).rejects.toThrow("selection changed");
  jest.setSystemTime(new Date(Date.now() + 1000));
  state = await applyM1Command({
    type: "setPractices",
    ids: first,
    expectedActiveIds: replacement,
    confirmed: true,
  });
  expect(state.activeIds).toEqual(first);
  expect(
    fixture.native
      .prepare(
        "SELECT count(*) AS n FROM practice_periods WHERE practice_id = 'listen.01'",
      )
      .get(),
  ).toMatchObject({ n: 2 });
  await applyM1Command({ type: "setDiscovery", keys: ["trust", "connection"] });
  state = await applyM1Command({ type: "setDiscovery", keys: [] });
  expect(state.activeIds).toEqual(first);
  expect(
    fixture.native.prepare("SELECT count(*) AS n FROM practice_periods").get(),
  ).toMatchObject({ n: 5 });
});

it("F05b keeps independent pauses and suppresses the Today cue until deliberately lifted", async () => {
  let state = await applyM1Command({
    type: "setPractices",
    ids: ["decisions.01"],
    expectedActiveIds: [],
    confirmed: false,
  });
  expect(todayCue(state, new Date())?.practice.id).toBe("decisions.01");
  state = await applyM1Command({
    type: "setPause",
    scope: "contact",
    endsAt: null,
  });
  expect(todayCue(state, new Date())).toBeNull();
  await expect(
    applyM1Command({
      type: "setPractices",
      ids: ["listen.01"],
      expectedActiveIds: ["decisions.01"],
      confirmed: true,
    }),
  ).rejects.toThrow("unavailable");
  state = await applyM1Command({
    type: "setPause",
    scope: "full",
    endsAt: null,
  });
  state = await applyM1Command({ type: "endPause", scope: "contact" });
  expect(state.pauses.full).toBeDefined();
  expect(todayCue(state, new Date())).toBeNull();
  state = await applyM1Command({ type: "endPause", scope: "full" });
  expect(todayCue(state, new Date())?.practice.id).toBe("decisions.01");
});

it("F04 stores only today's override and rejects a stale day", async () => {
  const day = "2026-12-23";
  const state = await applyM1Command({
    type: "setDayChoice",
    day,
    dayType: "home",
    rest: true,
  });
  expect(state.dayChoice).toEqual({ day, dayType: "home", rest: true });
  await expect(
    applyM1Command({
      type: "setDayChoice",
      day: "2026-12-22",
      dayType: "office",
      rest: false,
    }),
  ).rejects.toThrow("Invalid day");
  jest.setSystemTime(new Date(2026, 11, 24, 0, 0));
  expect((await readM1State()).dayChoice).toBeNull();
  expect(
    fixture.native.prepare("SELECT day FROM day_choices").get(),
  ).toMatchObject({ day });
});
