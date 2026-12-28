import React, { useCallback } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { TabFrame } from "../../../components/TabFrame";
import { useNow } from "../../../screens/M1Shared";
import { localClock } from "../../../features/today/rules";
import { PlansScreen } from "../../../screens/plans/PlansScreen";
import { readPlanDay } from "../../../storage/planRepository";
import { usePlanRefresh } from "../../../screens/plans/usePlanRefresh";

export default function PlansRoute() {
  const router = useRouter();
  const { day, section, request } = useLocalSearchParams<{
    day?: string;
    section?: string;
    request?: string;
  }>();
  const clock = localClock(useNow());
  const today = clock.day;
  const { key: refreshKey, focused } = usePlanRefresh();
  const openPlan = useCallback(
    (ref: string) => router.push({ pathname: "/plan/[ref]", params: { ref } }),
    [router],
  );
  const createPlan = useCallback(
    (day: string) =>
      router.push({
        pathname: "/capture/[kind]",
        params: { kind: "plan", day },
      }),
    [router],
  );
  return (
    <TabFrame>
      <PlansScreen
        today={today}
        calendarKey={JSON.stringify([
          clock.day,
          clock.zone,
          clock.offsetMinutes,
        ])}
        initialDay={typeof day === "string" ? day : undefined}
        focusSection={section === "open" ? "open" : undefined}
        requestKey={typeof request === "string" ? request : undefined}
        refreshKey={refreshKey}
        enabled={focused}
        readDay={readPlanDay}
        openPlan={openPlan}
        createPlan={createPlan}
      />
    </TabFrame>
  );
}
