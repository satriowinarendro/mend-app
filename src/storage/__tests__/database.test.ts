import { parseLifecycleMarker } from "../lifecycleMarker";
import { databaseFileDirectoryUri } from "../databasePath";

const a = { slot: "a", id: "00000000-0000-4000-8000-000000000001" };
const b = { slot: "b", id: "00000000-0000-4000-8000-000000000002" };
it("escapes file paths for native existence checks", () => {
  expect(databaseFileDirectoryUri("/synthetic/a b#%")).toBe(
    "file:///synthetic/a%20b%23%25",
  );
  expect(databaseFileDirectoryUri("file:///synthetic/a%20b")).toBe(
    "file:///synthetic/a%20b",
  );
  expect(() => databaseFileDirectoryUri("relative")).toThrow();
});
it("accepts only coherent lifecycle states", () => {
  expect(
    parseLifecycleMarker(
      JSON.stringify({ phase: "preview", active: a, candidate: b }),
    ).phase,
  ).toBe("preview");
  for (const value of [
    { phase: "active", active: null, candidate: null },
    { phase: "active", active: a, candidate: b },
    { phase: "deleting", active: a, candidate: b },
    { phase: "preview", active: a, candidate: a },
    { phase: "preview", active: a, candidate: { slot: "b", id: null } },
    { phase: "cleanup", active: b, candidate: { slot: "legacy", id: a.id } },
    { phase: "active", active: a, candidate: null, extra: true },
  ])
    expect(() => parseLifecycleMarker(JSON.stringify(value))).toThrow(
      "Storage recovery required",
    );
});
