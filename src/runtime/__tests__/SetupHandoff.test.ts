import { createSetupHandoff } from "../SetupHandoff";

it("consumes only the explicitly saved main practice once", () => {
  const handoff = createSetupHandoff();
  expect(handoff.enterFromToday("a")).toBe(false);
  handoff.arm("a");
  expect(handoff.enterFromToday("a")).toBe(true);
  expect(handoff.isActive("a")).toBe(true);
  expect(handoff.enterFromToday("a")).toBe(false);
  expect(handoff.isActive("a")).toBe(true);
  handoff.finish();
  expect(handoff.isActive("a")).toBe(false);
  expect(handoff.enterFromToday("a")).toBe(false);
});

it("rejects a different restored main and clears failed or interrupted attempts", () => {
  const handoff = createSetupHandoff();
  handoff.arm("a");
  expect(handoff.enterFromToday("b")).toBe(false);
  expect(handoff.isActive("a")).toBe(false);
  handoff.arm("a");
  handoff.cancel();
  expect(handoff.enterFromToday("a")).toBe(false);
  expect(createSetupHandoff().enterFromToday("a")).toBe(false);
});
