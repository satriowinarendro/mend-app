import { Platform } from "react-native";

export type NotificationCapability =
  | "permission_required"
  | "app_blocked"
  | "channel_missing"
  | "channel_blocked"
  | "available"
  | "unavailable";
export type ScheduleResult =
  | "scheduled"
  | "exact_alarm_required"
  | "notifications_required"
  | "invalid"
  | "consumed"
  | "failed";
export type ReminderKind = "plan" | "transition";
export interface ReminderCapabilities {
  exactAlarms: boolean;
  notifications: NotificationCapability;
}
interface NativeReminders {
  getCapabilities(): Promise<ReminderCapabilities>;
  createChannel(): Promise<boolean>;
  requestNotifications(): Promise<void>;
  openExactAlarmSettings(): Promise<boolean>;
  openNotificationSettings(): Promise<boolean>;
  schedule(
    ref: string,
    trigger: number,
    expires: number,
    kind: ReminderKind,
  ): Promise<ScheduleResult>;
  scheduleDaily(
    ref: string,
    trigger: number,
    expires: number,
  ): Promise<ScheduleResult>;
  cancel(ref: string): Promise<boolean>;
  cancelAll(): Promise<boolean>;
}

function loadAndroidReminders(): NativeReminders | null {
  if (Platform.OS !== "android") return null;
  // Load the native bridge only on Android, including in host tests.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const expo = require("expo") as typeof import("expo");
  return expo.requireOptionalNativeModule<NativeReminders>("MendReminders");
}

const native = loadAndroidReminders();
const unavailable: ReminderCapabilities = {
  exactAlarms: false,
  notifications: "unavailable",
};

export const reminders = {
  async capabilities(): Promise<ReminderCapabilities> {
    try {
      return native ? await native.getCapabilities() : unavailable;
    } catch {
      return unavailable;
    }
  },
  async createChannel(): Promise<boolean> {
    try {
      return !!native && (await native.createChannel());
    } catch {
      return false;
    }
  },
  async requestNotifications(): Promise<void> {
    if (native) await native.requestNotifications();
  },
  async openExactAlarmSettings(): Promise<boolean> {
    try {
      return !!native && (await native.openExactAlarmSettings());
    } catch {
      return false;
    }
  },
  async openNotificationSettings(): Promise<boolean> {
    try {
      return !!native && (await native.openNotificationSettings());
    } catch {
      return false;
    }
  },
  async schedule(
    ref: string,
    trigger: number,
    expires: number,
    kind: ReminderKind,
  ): Promise<ScheduleResult> {
    try {
      return native
        ? await native.schedule(ref, trigger, expires, kind)
        : "failed";
    } catch {
      return "failed";
    }
  },
  async scheduleDaily(
    ref: string,
    trigger: number,
    expires: number,
  ): Promise<ScheduleResult> {
    try {
      return native
        ? await native.scheduleDaily(ref, trigger, expires)
        : "failed";
    } catch {
      return "failed";
    }
  },
  async cancel(ref: string): Promise<boolean> {
    try {
      return native ? await native.cancel(ref) : Platform.OS !== "android";
    } catch {
      return false;
    }
  },
  async cancelAll(): Promise<boolean> {
    try {
      // No native scheduler exists on web and other platforms.
      return native ? await native.cancelAll() : Platform.OS !== "android";
    } catch {
      return false;
    }
  },
};
