// Browser-only substitute for the native UUID generator.
let sequence = 0;
export function randomUUID() {
  return "browser-uuid-" + String(++sequence).padStart(5, "0");
}
