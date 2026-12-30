import React from "react";
import { Stack } from "expo-router";
import { colors } from "../../theme";
import { SetupDraftProvider } from "../../runtime/SetupDraft";

export const unstable_settings = {
  anchor: "setup/discover",
};

export default function SetupLayout() {
  return (
    <SetupDraftProvider>
      <Stack
        screenOptions={{
          headerTintColor: colors.action,
          headerStyle: { backgroundColor: colors.canvas },
          contentStyle: { backgroundColor: colors.canvas },
        }}
      >
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="setup/discover" options={{ headerShown: false }} />
        <Stack.Screen
          name="setup/situations"
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="setup/suggestions"
          options={{ headerShown: false }}
        />
        <Stack.Screen name="setup/[screen]" options={{ title: "Mend" }} />
      </Stack>
    </SetupDraftProvider>
  );
}
