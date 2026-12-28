import React from "react";
import { NativeTabs } from "expo-router/native-tabs";
import { colors } from "../../../theme";

export const unstable_settings = { anchor: "today" };

export default function TabsLayout() {
  return (
    <NativeTabs
      backgroundColor={colors.canvas}
      tintColor={colors.action}
      iconColor={colors.muted}
      indicatorColor={colors.mint}
    >
      <NativeTabs.Trigger name="today">
        <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="today" sf="calendar" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="plans">
        <NativeTabs.Trigger.Label>Plans</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="event_note" sf="calendar.badge.clock" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="notes">
        <NativeTabs.Trigger.Label>Notes</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon md="description" sf="note.text" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
