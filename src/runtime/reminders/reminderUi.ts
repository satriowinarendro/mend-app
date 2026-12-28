import {
  readReminderState,
  reconcileReminders,
  type DeliveryState,
} from "./reminderCoordinator";
import { reminders } from "./nativeReminders";

export type ReminderAction =
  "permission" | "notification_settings" | "exact_settings" | "retry";
export interface ReminderPresentation {
  state: DeliveryState;
  action: ReminderAction | null;
}

export function refreshReminderDelivery(): Promise<void> {
  return reconcileReminders();
}

export async function reminderPresentation(
  ref: string,
): Promise<ReminderPresentation> {
  let state = await readReminderState(ref);
  if (state !== "needs_attention" && state !== "scheduled")
    return { state, action: null };
  const caps = await reminders.capabilities();
  if (
    state === "scheduled" &&
    caps.exactAlarms &&
    caps.notifications === "available"
  )
    return { state, action: null };
  // Permission can change while the application is in the background.
  state = "needs_attention";
  if (caps.notifications === "permission_required")
    return { state, action: "notification_settings" };
  if (
    caps.notifications === "app_blocked" ||
    caps.notifications === "channel_blocked"
  )
    return { state, action: "notification_settings" };
  if (caps.notifications === "channel_missing")
    return { state, action: "permission" };
  if (!caps.exactAlarms && caps.notifications === "available")
    return { state, action: "exact_settings" };
  return {
    state,
    action: caps.notifications === "unavailable" ? null : "retry",
  };
}

/** Only an explicit save with a changed reminder may trigger the OS prompt. */
export async function settleReminderSave(
  ref: string,
  requestPermission: boolean,
): Promise<DeliveryState | null> {
  try {
    let state = await readReminderState(ref);
    if (state === "dormant") return null;
    if (requestPermission && state !== "paused" && state !== "expired") {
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
          // The plan is already saved. The detail view can offer another review.
        }
      }
      await reconcileReminders();
      state = await readReminderState(ref);
    }
    return state;
  } catch {
    return "needs_attention";
  }
}

/** Each OS permission or settings action requires its own deliberate tap. */
export async function performReminderAction(
  action: ReminderAction,
): Promise<boolean> {
  try {
    if (action === "permission") {
      await reminders.createChannel();
      await reminders.requestNotifications();
      const caps = await reminders.capabilities();
      if (caps.notifications === "permission_required") {
        // Leave Settings to a subsequent explicit action.
        return false;
      }
    } else if (action === "notification_settings") {
      return await reminders.openNotificationSettings();
    } else if (action === "exact_settings") {
      return await reminders.openExactAlarmSettings();
    }
    await reconcileReminders();
    return true;
  } catch {
    return false;
  }
}
