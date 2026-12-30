import React from "react";
import { Stack } from "expo-router";

export default function MainLayout() {
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="finish-setup"
        options={{ title: "Finish setup", headerShown: false }}
      />
      <Stack.Screen
        name="add"
        options={{ title: "Add", presentation: "modal", headerShown: false }}
      />
      <Stack.Screen
        name="capture/[kind]"
        options={{ title: "Add", presentation: "modal" }}
      />
      <Stack.Screen
        name="journal/[day]"
        options={{ title: "Journal", headerBackButtonMenuEnabled: false }}
      />
      <Stack.Screen name="note/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="notes/archive" options={{ headerShown: false }} />
      <Stack.Screen name="plan/[ref]" options={{ title: "Plan details" }} />
      <Stack.Screen
        name="reminders"
        options={{ title: "Reminders", presentation: "modal" }}
      />
      <Stack.Screen name="help" options={{ title: "Help" }} />
      <Stack.Screen name="settings/index" options={{ title: "Settings" }} />
      <Stack.Screen name="settings/privacy" options={{ title: "Privacy" }} />
      <Stack.Screen
        name="settings/transitions"
        options={{ title: "Capacity reminders" }}
      />
      <Stack.Screen name="[screen]" options={{ title: "Mend" }} />
    </Stack>
  );
}
