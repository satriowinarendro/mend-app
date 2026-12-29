import React from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { ReminderSettingsScreen } from "../../src/screens/settings/ReminderSettingsScreen";
import { TransitionRemindersScreen } from "../../src/screens/settings/TransitionRemindersScreen";

// Disposable, in-memory transition schedules and permission state.
const rows = new Map();
let serial = 0;
let permission = "permission_required";
const readNotifications = async () => permission;
const reviewNotifications = async () => {
  permission = "available";
  return true;
};
const readTransitionCount = async () => ({
  total: rows.size,
  enabled: [...rows.values()].filter((item) => item.enabled).length,
});
const readCoverage = async () =>
  [...rows.values()].some((item) => item.enabled)
    ? { throughDay: "2026-10-31" }
    : null;
const list = async () => [...rows.values()].sort((a, b) => a.minute - b.minute);
const save = async (draft, existing) => {
  const id = existing?.id ?? String(++serial);
  const item = { ...draft, id, revision: (existing?.revision ?? 0) + 1 };
  rows.set(id, item);
  return item;
};
const remove = async ({ id }) => {
  rows.delete(id);
};
const settle = async (_id, enable) => {
  if (enable) permission = "available";
};
const readPresentation = async () => ({
  state: permission === "available" ? "scheduled" : "needs_attention",
  action: permission === "available" ? null : "permission",
});
const review = async () => {
  permission = "available";
  return true;
};

export function BrowserSettings() {
  const router = useRouter();
  const [refreshKey, setRefreshKey] = React.useState(0);
  useFocusEffect(
    React.useCallback(() => {
      setRefreshKey((n) => n + 1);
    }, []),
  );
  return (
    <ReminderSettingsScreen
      readNotifications={readNotifications}
      reviewNotifications={reviewNotifications}
      readTransitionCount={readTransitionCount}
      readCoverage={readCoverage}
      refreshKey={refreshKey}
      openTransitions={() => router.push("/settings/transitions")}
      openPrivacy={(mode) =>
        router.push(
          mode === "restore"
            ? "/restore"
            : { pathname: "/settings/privacy", params: { mode } },
        )
      }
      openPause={() =>
        router.push({ pathname: "/[screen]", params: { screen: "pause" } })
      }
      back={router.back}
    />
  );
}
export function BrowserTransitions() {
  const router = useRouter();
  return (
    <TransitionRemindersScreen
      list={list}
      save={save}
      remove={remove}
      settle={settle}
      readPresentation={readPresentation}
      review={review}
      back={router.back}
    />
  );
}
