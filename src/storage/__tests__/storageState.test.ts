import { storageAction } from "../storageState";

const key = "a".repeat(64);

it("creates only when no previous state exists", () => {
  expect(storageAction(null, null, false, false)).toBe("create");
  expect(storageAction(null, null, false, true)).toBe("recover");
  expect(storageAction(null, key, false, false)).toBe("recover");
  expect(storageAction("creating", key, true, false)).toBe("recover");
});

it("requires the base database and valid key for a ready store", () => {
  expect(storageAction("ready", key, true, false)).toBe("open");
  expect(storageAction("ready", key, false, true)).toBe("recover");
  expect(storageAction("ready", null, true, false)).toBe("recover");
  expect(storageAction("ready", "invalid", true, false)).toBe("recover");
});
