import React from "react";
import { Stack, useRouter } from "expo-router";
import { RestoreBackupScreen } from "../screens/settings/PrivacyScreens";
import { useM1 } from "../runtime/M1Provider";
export default function RestoreRoute() {
  const router = useRouter();
  const { refresh, state } = useM1();
  async function reset() {
    await refresh();
    router.dismissAll();
    router.replace("/");
  }
  const back = () =>
    router.canGoBack()
      ? router.back()
      : router.replace(state.setupComplete ? "/settings" : "/setup/discover");
  return (
    <>
      <Stack.Screen options={{ title: "Restore backup" }} />
      <RestoreBackupScreen back={back} onReset={reset} />
    </>
  );
}
