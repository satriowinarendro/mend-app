// Browser verification uses synthetic plans and never requests OS permissions.
export async function reminderPresentation() {
  return { state: "dormant", action: null };
}
export async function settleReminderSave() {
  return null;
}
export async function performReminderAction() {
  return false;
}
export async function refreshReminderDelivery() {}
