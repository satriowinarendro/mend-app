// Browser-only preferences and permission state. No native alarms are created.
let setting = { enabled: false, minute: 1080, reviewed: true };
let allowed = false;
const denied = new URLSearchParams(location.search).get("denied") === "1";

export async function readDailyCheckIn() {
  return { ...setting };
}
export async function saveDailyCheckIn(input) {
  setting = { ...input, reviewed: true };
}
export async function settleDailyCheckInSave(requestPermission) {
  if (requestPermission && !denied) allowed = true;
}
export async function dailyCheckInPresentation() {
  return {
    state: !setting.enabled
      ? "dormant"
      : allowed
        ? "scheduled"
        : "needs_attention",
    action: setting.enabled && !allowed ? "permission" : null,
    coverageDay: null,
  };
}
export async function listTransitionReminders() {
  return [];
}
