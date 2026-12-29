// Browser-only synthetic file operations. No real files or credentials are accessed.
let preview = null;
const listeners = new Set();
export const getPreview = () => preview;
export const subscribePreview = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export function publishPreview(value) {
  preview = value;
  listeners.forEach((listener) => listener());
}
export async function stageRestore() {
  return {
    token: "synthetic",
    date: "2026-12-22T18:30:00.000Z",
    practices: 2,
    plans: 3,
    notes: 4,
    journalDays: 2,
    empty: false,
  };
}
export async function cancelRestore() {}
export async function confirmRestore() {}
export async function confirmDelete() {}
export async function exportBackup() {
  return true;
}
