import React from "react";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import { ReminderSettingsScreen } from "../../../screens/settings/ReminderSettingsScreen";
import {
  reminders,
  type NotificationCapability,
} from "../../../runtime/reminders/nativeReminders";
import { performReminderAction } from "../../../runtime/reminders/reminderUi";
import { readReminderCoverage } from "../../../runtime/reminders/reminderCoordinator";
import { listTransitionReminders } from "../../../storage/transitionReminderRepository";

const readNotifications = async () =>
  (await reminders.capabilities()).notifications;
const reviewNotifications = (state: NotificationCapability) =>
  performReminderAction(
    state === "permission_required" || state === "channel_missing"
      ? "permission"
      : "notification_settings",
  );
const readTransitionCount = async () => {
  const items = await listTransitionReminders();
  return {
    total: items.length,
    enabled: items.filter((item) => item.enabled).length,
  };
};

export default function SettingsRoute() {
  const router = useRouter();
  const [refreshKey, setRefreshKey] = React.useState(0);
  useFocusEffect(
    React.useCallback(() => {
      setRefreshKey((n) => n + 1);
    }, []),
  );
  return (
    <>
      <Stack.Screen options={{ title: "Settings" }} />
      <ReminderSettingsScreen
        readNotifications={readNotifications}
        reviewNotifications={reviewNotifications}
        readTransitionCount={readTransitionCount}
        readCoverage={readReminderCoverage}
        refreshKey={refreshKey}
        openTransitions={() => router.push("/settings/transitions")}
        openPrivacy={(mode) =>
          mode === "restore"
            ? router.push("/restore")
            : router.push({ pathname: "/settings/privacy", params: { mode } })
        }
        openPause={() =>
          router.push({ pathname: "/[screen]", params: { screen: "pause" } })
        }
        back={() =>
          router.canGoBack() ? router.back() : router.replace("/today")
        }
      />
    </>
  );
}
