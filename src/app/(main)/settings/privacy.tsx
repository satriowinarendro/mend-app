import React from "react";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { AppLockSettingsScreen } from "../../../screens/settings/AppLockSettingsScreen";
import {
  BackupScreen,
  DeleteAllScreen,
} from "../../../screens/settings/PrivacyScreens";
import { useM1 } from "../../../runtime/M1Provider";

export default function PrivacyRoute() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const router = useRouter();
  const { refresh } = useM1();
  const back = () =>
    router.canGoBack() ? router.back() : router.replace("/settings");
  async function reset() {
    await refresh();
    router.dismissAll();
    router.replace("/");
  }
  return (
    <>
      <Stack.Screen options={{ title: "Privacy" }} />
      {mode === "lock" ? (
        <AppLockSettingsScreen back={back} />
      ) : mode === "backup" ? (
        <BackupScreen back={back} />
      ) : mode === "delete" ? (
        <DeleteAllScreen back={back} onReset={reset} />
      ) : (
        <BackupScreen back={back} />
      )}
    </>
  );
}
