import { Platform } from "react-native";
import type { OpenReminderMember } from "./resolveReminderGroup";

export interface OpenReminderGroup {
  generation: string;
  members: OpenReminderMember[];
}

interface NativeReminderOpen {
  consumeOpenGroup(): Promise<OpenReminderGroup | null>;
  resolveOpenGroup(generation: string): Promise<OpenReminderMember[]>;
  addListener(
    event: "onReminderOpen",
    listener: () => void,
  ): { remove(): void };
}

function loadBridge(): NativeReminderOpen | null {
  if (Platform.OS !== "android") return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const expo = require("expo") as typeof import("expo");
  return expo.requireOptionalNativeModule<NativeReminderOpen>("MendReminders");
}

const native = loadBridge();

export const reminderOpenBridge = {
  consume: () => native?.consumeOpenGroup() ?? Promise.resolve(null),
  resolve: (generation: string) =>
    native?.resolveOpenGroup(generation) ?? Promise.resolve([]),
  subscribe: (listener: () => void) =>
    native?.addListener("onReminderOpen", listener) ?? { remove() {} },
};
