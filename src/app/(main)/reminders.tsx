import React, { useCallback, useEffect, useRef, useState } from "react";
import { Stack, useRouter } from "expo-router";
import * as Crypto from "expo-crypto";
import { ReminderDestinationScreen } from "../../screens/reminders/ReminderDestinationScreen";
import { PlanDetailView } from "../../screens/plans/PlanRouteViews";
import { useReminderTapClaim } from "../../runtime/reminders/ReminderTapProvider";
import { reminderOpenBridge } from "../../runtime/reminders/reminderOpenBridge";
import { resolveReminderGroup } from "../../runtime/reminders/resolveReminderGroup";
import { capacityServices } from "../../runtime/capacityServices";
import {
  applyReminderCapacityCommand,
  ReminderUnavailableError,
} from "../../runtime/reminders/guardedReminderCapacity";
import { CapacityEditorBlocked } from "../../screens/capacity/useCapacityFlow";
import type { GuardedCapacityLog } from "../../screens/reminders/ReminderDestinationScreen";
import { Body, Screen } from "../../components/ui";
import type { EditorGuard } from "../../screens/plans/PlanEditor";

export default function ReminderRoute() {
  const router = useRouter();
  const claim = useReminderTapClaim();
  const claimed = useRef(false);
  const [generation, setGeneration] = useState<string | null | undefined>(
    undefined,
  );
  useEffect(() => {
    if (!claimed.current) {
      claimed.current = true;
      setGeneration(claim());
    }
  }, [claim]);
  const resolve = useCallback(
    () =>
      generation
        ? resolveReminderGroup(() => reminderOpenBridge.resolve(generation))
        : Promise.resolve([]),
    [generation],
  );
  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/today");
  }, [router]);
  const openDailyCheckIn = useCallback(
    (day: string | null, grouped: boolean) => {
      if (!day) {
        router.replace("/today");
        return;
      }
      const href = {
        pathname: "/journal/[day]" as const,
        params: { day, quickCheckIn: "1" },
      };
      if (grouped) router.push(href);
      else router.replace(href);
    },
    [router],
  );
  const renderPlan = useCallback(
    (
      ref: string,
      onClose: () => void,
      onGuardChange: (guard: EditorGuard) => void,
    ) => (
      <PlanDetailView
        refId={ref}
        onClose={onClose}
        onGuardChange={onGuardChange}
      />
    ),
    [],
  );
  const guardedLog = useCallback<GuardedCapacityLog>(
    async (target, command) => {
      if (!generation) throw new CapacityEditorBlocked();
      try {
        return await applyReminderCapacityCommand(generation, target, command);
      } catch (error) {
        if (error instanceof ReminderUnavailableError)
          throw new CapacityEditorBlocked();
        throw error;
      }
    },
    [generation],
  );
  return (
    <>
      <Stack.Screen options={{ title: "Reminders" }} />
      {generation === undefined ? (
        <Screen>
          <Body>Checking reminders…</Body>
        </Screen>
      ) : (
        <ReminderDestinationScreen
          resolve={resolve}
          renderPlan={renderPlan}
          capacity={capacityServices}
          guardedLog={guardedLog}
          makeId={Crypto.randomUUID}
          close={close}
          openDailyCheckIn={openDailyCheckIn}
        />
      )}
    </>
  );
}
