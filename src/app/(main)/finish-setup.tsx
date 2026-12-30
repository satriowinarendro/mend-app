import React from "react";
import { Redirect, Stack, useFocusEffect, useRouter } from "expo-router";
import { useM1 } from "../../runtime/M1Provider";
import { useSetupHandoff } from "../../runtime/SetupHandoff";
import { FinishSetupScreen } from "../../screens/settings/FinishSetupScreen";

export default function FinishSetupRoute() {
  const { state } = useM1();
  const handoff = useSetupHandoff();
  const router = useRouter();
  const [refreshKey, setRefreshKey] = React.useState(0);
  useFocusEffect(
    React.useCallback(() => {
      setRefreshKey((key) => key + 1);
    }, []),
  );
  if (!state.setupComplete || !handoff.isActive(state.activeIds[0]))
    return <Redirect href="/today" />;
  return (
    <>
      <Stack.Screen options={{ title: "Finish setup", headerShown: false }} />
      <FinishSetupScreen
        activeIds={state.activeIds}
        refreshKey={refreshKey}
        addPractice={() =>
          router.push({
            pathname: "/[screen]",
            params: {
              screen: "catalog",
              slot: String(state.activeIds.length),
              returnTo: "finish-setup",
            },
          })
        }
        openCapacityReminders={() => router.push("/settings/transitions")}
        continueToToday={() => {
          handoff.finish();
          router.dismissTo("/today");
        }}
      />
    </>
  );
}
