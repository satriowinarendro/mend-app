export type SafeEdge = "top" | "right" | "bottom" | "left";

// Sheet content has a design gutter inside each system inset. Keep both
// contributions here so physical padding cannot override a style shorthand.
export function sheetPadding(
  insets: { left: number; right: number; bottom: number },
  gutter: number,
  keyboard: boolean,
  minimumBottom: number,
) {
  return {
    paddingLeft: insets.left + gutter,
    paddingRight: insets.right + gutter,
    paddingBottom: Math.max(keyboard ? 0 : insets.bottom, minimumBottom),
  };
}

export function unhandledEdges(
  requested: readonly SafeEdge[],
  handled: readonly SafeEdge[],
): SafeEdge[] {
  return requested.filter((edge) => !handled.includes(edge));
}

// Return the smallest scroll that reveals the input within the visible
// scroll viewport. A growing field can be taller than the viewport.
export function focusedScrollDelta(
  viewportTop: number,
  viewportHeight: number,
  inputTop: number,
  inputHeight: number,
  preferEnd = false,
): number {
  if (viewportHeight <= 0) return 0;
  const margin = 12;
  const bottom = viewportTop + viewportHeight;
  if (inputHeight > viewportHeight - margin * 2)
    return preferEnd
      ? inputTop + inputHeight - bottom + margin
      : inputTop - viewportTop - margin;
  if (inputTop < viewportTop + margin) return inputTop - viewportTop - margin;
  if (inputTop + inputHeight > bottom - margin)
    return Math.min(
      inputTop - viewportTop - margin,
      inputTop + inputHeight - bottom + margin,
    );
  return 0;
}
