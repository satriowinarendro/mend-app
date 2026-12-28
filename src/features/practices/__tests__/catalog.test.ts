import {
  browseGroups,
  browsePractices,
  getPractice,
  PRACTICES,
  suggestPractices,
} from "../catalog";

const safe = { contactPaused: false, fullPaused: false, rest: false };

it("Q198 browses the 42 bundled practices once across overlapping groups", () => {
  expect(PRACTICES).toHaveLength(42);
  expect(new Set(PRACTICES.map((p) => p.id)).size).toBe(42);
  const result = browsePractices("check in before", safe);
  expect(result.map((p) => p.id)).toEqual(["decisions.01"]);
  const groups = browseGroups("check in before", safe);
  expect(groups.trust?.map((p) => p.id)).toEqual(["decisions.01"]);
  expect(groups.communication?.map((p) => p.id)).toEqual(["decisions.01"]);
});

it("Q199 uses explicit situation order and filters before suggesting", () => {
  expect(suggestPractices([], ["invitation"], safe).map((p) => p.id)).toEqual([
    "decisions.01",
    "clarity.01",
    "reliable.02",
  ]);
  const paused = { ...safe, contactPaused: true };
  const results = suggestPractices(["trust"], ["invitation"], paused);
  expect(results.every((p) => p.scope === "private")).toBe(true);
  expect(results[0]?.id).toBe("reliable.02");
  expect(
    suggestPractices(["trust"], ["invitation"], { ...safe, fullPaused: true }),
  ).toEqual([]);
  expect(suggestPractices(["trust"], [], { ...safe, rest: true })).toEqual([]);
});

it("keeps manual-only practices out of suggestions while allowing eligible browsing", () => {
  expect(getPractice("space.03")?.checkIn.selection).toBe("manual_only");
  expect(browsePractices("State my own limit", safe).map((p) => p.id)).toEqual([
    "space.03",
  ]);
  expect(
    browsePractices("State my own limit", { ...safe, contactPaused: true }),
  ).toEqual([]);
  expect(
    suggestPractices(["trust", "connection", "communication"], [], safe).map(
      (p) => p.id,
    ),
  ).not.toContain("space.03");
});

it("Q206 deduplicates matches and respects all documented situation fixtures", () => {
  for (const [situation, ids] of [
    ["workFatigue", ["presence.01", "presence.02", "presence.03"]],
    ["listenFirst", ["listen.01", "listen.02", "listen.03"]],
    ["forgottenPromises", ["reliable.01", "reliable.02", "reliable.03"]],
    ["unevenPlanning", ["teamwork.01", "decisions.02", "teamwork.03"]],
  ] as const) {
    expect(
      suggestPractices(["trust"], [situation, situation], safe).map(
        (p) => p.id,
      ),
    ).toEqual(ids);
  }
});
