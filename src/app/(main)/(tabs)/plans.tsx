import React, { useCallback, useState } from "react";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { TabFrame } from "../../../components/TabFrame";
import { useNow } from "../../../screens/M1Shared";
import { localClock } from "../../../features/today/rules";
import { PlansScreen } from "../../../screens/plans/PlansScreen";
import { readPlanDay } from "../../../storage/planRepository";

export default function PlansRoute() {
  const router = useRouter();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const today = localClock(useNow()).day;
  const [refreshKey, setRefreshKey] = useState(0);
  useFocusEffect(
    useCallback(() => {
      setRefreshKey((n) => n + 1);
    }, []),
  );
  const openPlan = useCallback(
    (ref: string) => {
      router.push({ pathname: "/plan/[ref]", params: { ref } });
    },
    [router],
  );
  const createPlan = useCallback(
    (day: string) => {
      router.push({
        pathname: "/capture/[kind]",
        params: { kind: "plan", day },
      });
    },
    [router],
  );
  return (
    <TabFrame>
      <PlansScreen
        today={today}
        initialDay={typeof day === "string" ? day : undefined}
        refreshKey={refreshKey}
        readDay={readPlanDay}
        openPlan={openPlan}
        createPlan={createPlan}
      />
    </TabFrame>
  );
}
