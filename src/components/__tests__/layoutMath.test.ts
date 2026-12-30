import {
  focusedScrollDelta,
  sheetPadding,
  unhandledEdges,
} from "../layoutMath";

describe("system inset ownership", () => {
  it("applies each requested edge only once across nested surfaces", () => {
    expect(
      unhandledEdges(["top", "left", "right", "bottom"], ["top", "left"]),
    ).toEqual(["right", "bottom"]);
    expect(unhandledEdges(["bottom"], ["top", "bottom"])).toEqual([]);
  });

  it.each([
    [390, 24],
    [320, 16],
  ])("keeps the sheet gutter on a %i dp screen", (width, gutter) => {
    const padding = sheetPadding(
      { left: 0, right: 0, bottom: 0 },
      gutter,
      false,
      16,
    );
    expect(padding.paddingLeft).toBe(gutter);
    expect(padding.paddingRight).toBe(gutter);
    expect(width - padding.paddingLeft - padding.paddingRight).toBeGreaterThan(
      0,
    );
  });

  it("adds asymmetric system insets once and drops the bottom inset for the keyboard", () => {
    const insets = { left: 28, right: 4, bottom: 24 };
    expect(sheetPadding(insets, 16, false, 16)).toEqual({
      paddingLeft: 44,
      paddingRight: 20,
      paddingBottom: 24,
    });
    expect(sheetPadding(insets, 16, true, 16)).toEqual({
      paddingLeft: 44,
      paddingRight: 20,
      paddingBottom: 16,
    });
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
