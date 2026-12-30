import {
  readDailyCheckIn,
  saveDailyCheckIn,
} from "../../storage/dailyCheckInRepository";
import {
  readDailyCheckInState,
  readDailyCheckInCoverage,
  reconcileReminders,
  type DeliveryState,
} from "./reminderCoordinator";
import { reminders } from "./nativeReminders";
import type { ReminderAction } from "./reminderUi";

export { readDailyCheckIn, saveDailyCheckIn };
export type { DailyCheckInPreference } from "../../storage/dailyCheckInRepository";

export interface DailyCheckInPresentation {
  state: DeliveryState | "no_practices";
  action: ReminderAction | null;
  coverageDay: string | null;
}

export async function dailyCheckInPresentation(): Promise<DailyCheckInPresentation> {
  let state = await readDailyCheckInState();
  const coverageDay =
    state === "dormant" || state === "no_practices"
      ? null
      : await readDailyCheckInCoverage();
  if (state !== "needs_attention" && state !== "scheduled")
    return { state, action: null, coverageDay };
  const caps = await reminders.capabilities();
  if (
    state === "scheduled" &&
    caps.exactAlarms &&
    caps.notifications === "available"
  )
    return { state, action: null, coverageDay };
  state = "needs_attention";
  let action: ReminderAction | null = null;
  if (
    caps.notifications === "permission_required" ||
    caps.notifications === "app_blocked" ||
    caps.notifications === "channel_blocked"
  )
    action = "notification_settings";
  else if (caps.notifications === "channel_missing") action = "permission";
  else if (!caps.exactAlarms && caps.notifications === "available")
    action = "exact_settings";
  else if (caps.notifications !== "unavailable") action = "retry";
  return { state, action, coverageDay };
}

/** Call only after the user explicitly enables delivery. */
export async function settleDailyCheckInSave(
  requestPermission: boolean,
): Promise<void> {
  if (!requestPermission) return;
  const preference = await readDailyCheckIn();
  if (!preference.enabled || !preference.reviewed) return;
  const state = await readDailyCheckInState();
  if (state === "no_practices" || state === "paused" || state === "dormant")
    return;
  let caps = await reminders.capabilities();
  if (
    caps.notifications === "channel_missing" ||
    caps.notifications === "permission_required"
  ) {
    await reminders.createChannel();
    caps = await reminders.capabilities();
  }
  if (caps.notifications === "permission_required") {
    try {
      await reminders.requestNotifications();
    } catch {
      /* The preference remains saved. */
    }
  }
  await reconcileReminders();
}
