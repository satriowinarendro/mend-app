import React from "react";
import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { M1Provider, useM1 } from "../runtime/M1Provider";
import { ActionButton, Body, Heading, Screen } from "../components/ui";
import { colors } from "../theme";
import { ReminderTapProvider } from "../runtime/reminders/ReminderTapProvider";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <M1Provider
        fallback={(error, retry) => (
          <Screen>
            <Heading>Mend</Heading>
            <Body accessibilityLiveRegion="polite">
              {error ?? "Opening protected storage…"}
            </Body>
            {error ? <ActionButton label="Try again" onPress={retry} /> : null}
          </Screen>
        )}
      >
        <RootStack />
      </M1Provider>
    </SafeAreaProvider>
  );
}

function RootStack() {
  const { state } = useM1();
  return (
    <ReminderTapProvider enabled={state.setupComplete}>
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: colors.canvas },
          headerTintColor: colors.action,
          headerStyle: { backgroundColor: colors.canvas },
          headerTitleStyle: { color: colors.text },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Protected guard={!state.setupComplete} redirectTo="(main)">
          <Stack.Screen name="(setup)" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={state.setupComplete} redirectTo="(setup)">
          <Stack.Screen name="(main)" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </ReminderTapProvider>
  );
}
