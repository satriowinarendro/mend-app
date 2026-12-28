// Locale-independent matching keeps search stable when the device locale changes.
// SQLite's built-in lower() only folds ASCII without an optional extension.
export function noteSearchKey(value: string): string {
  // Keep the original character offsets for bounded excerpts. U+0130 would
  // otherwise lowercase to two code points.
  return value.replace(/İ/g, "i").toLowerCase();
}

export function noteTagKey(value: string): string {
  return noteSearchKey(value.trim().normalize("NFC"));
}
