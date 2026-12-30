import React, { useCallback, useRef } from "react";
import { ReminderDestinationScreen } from "../../src/screens/reminders/ReminderDestinationScreen";
import { PlanDetail } from "../../src/screens/plans/PlanDetail";

// Synthetic destinations for browser interaction checks. No native token is used.
const plan = {
  kind: "plan",
  ref: "fixture-plan",
  title: "Fictional reminder plan",
  promise: true,
  revision: 1,
  trigger: 10,
};
const transition = {
  kind: "transition",
  id: "fixture-transition",
  label: "After work",
  revision: 1,
  trigger: 10,
};
const daily = {
  kind: "daily_check_in",
  id: "daily-check-in",
  day: "2026-12-22",
  revision: 1,
  trigger: 10,
};
const item = {
  ref: plan.ref,
  planId: "fixture-plan",
  sourceDay: "2026-12-22",
  day: "2026-12-22",
  time: 1140,
  title: plan.title,
  promise: true,
  weekdays: [],
  reminderTime: null,
  revision: 1,
  creationOrder: 1,
  outcome: null,
};
const readOccurrence = async () => item;
const noWrite = async () => {
  throw new Error("Not available in this fixture");
};
const renderPlan = (ref, close) => (
  <PlanDetail
    refId={ref}
    today="2026-12-22"
    readOccurrence={readOccurrence}
    edit={noWrite}
    record={noWrite}
    close={close}
  />
);
let serial = 0;
const makeId = () => "fixture-capacity-" + ++serial;
export function BrowserReminderDestination({
  capacity,
  close,
  openDailyCheckIn,
}) {
  const group = new URLSearchParams(location.search).get("group");
  const calls = useRef(0);
  const resolve = useCallback(async () => {
    calls.current++;
    if ((group === "stale" || group === "daily-stale") && calls.current > 1)
      return [];
    if (group === "plan") return [plan];
    if (group === "transition") return [transition];
    if (group === "daily") return [daily];
    if (group === "daily-mixed" || group === "daily-stale")
      return [plan, daily];
    return [plan, transition];
  }, [group]);
  const guardedLog = useCallback(
    (_target, command) => capacity.applyCapacity(command),
    [capacity],
  );
  return (
    <ReminderDestinationScreen
      resolve={resolve}
      renderPlan={renderPlan}
      capacity={capacity}
      guardedLog={guardedLog}
      makeId={makeId}
      close={close}
      openDailyCheckIn={openDailyCheckIn}
    />
  );
}
