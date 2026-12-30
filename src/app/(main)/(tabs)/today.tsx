import React, { useCallback } from "react";
import * as Crypto from "expo-crypto";
import { useRouter } from "expo-router";
import { TabFrame } from "../../../components/TabFrame";
import { TodayScreen } from "../../../screens/M1Screens";
import { useM1 } from "../../../runtime/M1Provider";
import { useM1Navigation } from "../../../runtime/useM1Navigation";
import { capacityServices } from "../../../runtime/capacityServices";
import { readTodayNotes } from "../../../storage/noteRepository";
import { readTodayPlans } from "../../../storage/planRepository";
import {
  nextPlansRequest,
  usePlanRefresh,
} from "../../../screens/plans/usePlanRefresh";

export default function TodayRoute() {
  const { state, dispatch } = useM1();
  const navigation = useM1Navigation(state.setupComplete);
  const router = useRouter();
  const { key: refreshKey, focused } = usePlanRefresh();
  const openPlan = useCallback(
    (ref: string) => router.push({ pathname: "/plan/[ref]", params: { ref } }),
    [router],
  );
  const openPlans = useCallback(
    (day: string, section?: "open") =>
      router.navigate({
        pathname: "/plans",
        params: {
          day,
          section: section ?? "day",
          request: nextPlansRequest(),
        },
      }),
    [router],
  );
  const openNote = useCallback(
    (id: string) => router.push({ pathname: "/note/[id]", params: { id } }),
    [router],
  );
  const openJournal = useCallback(
    (day: string) =>
      router.push({ pathname: "/journal/[day]", params: { day } }),
    [router],
  );
  return (
    <TabFrame>
      <TodayScreen
        state={state}
        dispatch={dispatch}
        {...navigation}
        readPlans={readTodayPlans}
        capacityServices={capacityServices}
        capacityMakeId={Crypto.randomUUID}
        refreshKey={refreshKey}
        enabled={focused}
        openCapacityReminders={() => router.push("/settings/transitions")}
        openJournal={openJournal}
        openQuickCheckIn={(day) =>
          router.push({
            pathname: "/journal/[day]",
            params: { day, quickCheckIn: "1" },
          })
        }
        readNotes={readTodayNotes}
        openNote={openNote}
        openPlan={openPlan}
        openPlans={openPlans}
      />
    </TabFrame>
  );
}
