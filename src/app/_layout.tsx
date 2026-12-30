import React from "react";
import {
  Stack,
  usePathname,
  useRootNavigationState,
  useRouter,
} from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { M1Provider, useM1 } from "../runtime/M1Provider";
import { StorageFallback } from "../runtime/StorageFallback";
import { colors } from "../theme";
import { ReminderTapProvider } from "../runtime/reminders/ReminderTapProvider";
import { AppLockGate } from "../runtime/AppLock";
import { SetupHandoffProvider, useSetupHandoff } from "../runtime/SetupHandoff";
import { getPreview, subscribePreview } from "../runtime/backupWorkflow";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppLockGate>
        <M1Provider
          fallback={(error, retry) => (
            <StorageFallback error={error} retry={retry} />
          )}
        >
          <SetupHandoffProvider>
            <RootStack />
          </SetupHandoffProvider>
        </M1Provider>
      </AppLockGate>
    </SafeAreaProvider>
  );
}

function RootStack() {
  const { state } = useM1();
  const router = useRouter();
  const pathname = usePathname();
  const navigation = useRootNavigationState();
  const handoff = useSetupHandoff();
  const previousPath = React.useRef(pathname);
  const preview = React.useSyncExternalStore(
    subscribePreview,
    getPreview,
    getPreview,
  );
  React.useEffect(() => {
    if (preview && pathname !== "/restore") router.push("/restore");
  }, [preview, pathname, router]);
  React.useEffect(() => {
    if (
      pathname === "/restore" ||
      pathname === "/settings/privacy" ||
      (pathname === "/today" && previousPath.current === "/finish-setup")
    )
      handoff.finish();
    previousPath.current = pathname;
    if (
      navigation?.key &&
      pathname === "/today" &&
      state.setupComplete &&
      handoff.enterFromToday(state.activeIds[0])
    )
      router.replace("/finish-setup");
  }, [
    navigation?.key,
    pathname,
    state.setupComplete,
    state.activeIds,
    handoff,
    router,
  ]);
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
        <Stack.Screen name="restore" options={{ title: "Restore backup" }} />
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
