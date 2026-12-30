import { focusedScrollDelta, unhandledEdges } from "../layoutMath";

describe("system inset ownership", () => {
  it("applies each requested edge only once across nested surfaces", () => {
    expect(
      unhandledEdges(["top", "left", "right", "bottom"], ["top", "left"]),
    ).toEqual(["right", "bottom"]);
    expect(unhandledEdges(["bottom"], ["top", "bottom"])).toEqual([]);
  });
});

describe("focused input scrolling", () => {
  it("leaves visible fields alone and reveals obscured fields", () => {
    expect(focusedScrollDelta(100, 300, 150, 48)).toBe(0);
    expect(focusedScrollDelta(100, 300, 380, 48)).toBe(40);
    expect(focusedScrollDelta(100, 300, 90, 48)).toBe(-22);
    expect(focusedScrollDelta(100, 0, 380, 48)).toBe(0);
  });

  it("can reveal either end of a field taller than the keyboard viewport", () => {
    expect(focusedScrollDelta(100, 300, 120, 500)).toBe(8);
    expect(focusedScrollDelta(100, 300, 120, 500, true)).toBe(232);
  });
});
