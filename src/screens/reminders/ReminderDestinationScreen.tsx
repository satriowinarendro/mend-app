import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { AppState, BackHandler, Platform } from "react-native";
import {
  ActionButton,
  Body,
  Heading,
  Screen,
  TextAction,
} from "../../components/ui";
import type {
  CapacityCommand,
  CapacityEvent,
} from "../../features/journal/types";
import { localClock } from "../../features/today/rules";
import type { ReminderGroupTarget } from "../../runtime/reminders/resolveReminderGroup";
import type {
  CapacityResult,
  CapacityServices,
} from "../capacity/capacityServices";
import {
  CapacityEditorBlocked,
  useCapacityFlow,
} from "../capacity/useCapacityFlow";
import { SettingsRow } from "../settings/ReminderSettingsScreen";
import type { EditorGuard } from "../plans/PlanEditor";

type Resolve = () => Promise<ReminderGroupTarget[]>;
export type TransitionTarget = Extract<
  ReminderGroupTarget,
  { kind: "transition" }
>;
export type GuardedCapacityLog = (
  target: TransitionTarget,
  command: Extract<CapacityCommand, { type: "log" }>,
) => Promise<CapacityResult | null>;

function sameTarget(a: ReminderGroupTarget, b: ReminderGroupTarget) {
  return (
    a.kind === b.kind &&
    a.revision === b.revision &&
    a.trigger === b.trigger &&
    (a.kind === "plan" && b.kind === "plan"
      ? a.ref === b.ref
      : a.kind === "transition" && b.kind === "transition"
        ? a.id === b.id
        : a.kind === "daily_check_in" &&
          b.kind === "daily_check_in" &&
          a.day === b.day)
  );
}

export function ReminderDestinationScreen({
  resolve,
  renderPlan,
  capacity,
  guardedLog,
  makeId,
  close,
  openDailyCheckIn,
}: {
  resolve: Resolve;
  renderPlan: (
    ref: string,
    close: () => void,
    onGuardChange: (guard: EditorGuard) => void,
  ) => React.ReactNode;
  capacity: CapacityServices;
  guardedLog: GuardedCapacityLog;
  makeId: () => string;
  close: () => void;
  openDailyCheckIn: (day: string | null, grouped: boolean) => void;
}) {
  const [targets, setTargets] = useState<ReminderGroupTarget[] | null>(null);
  const [selected, setSelected] = useState<ReminderGroupTarget | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [events, setEvents] = useState<CapacityEvent[]>([]);
  const [planGuard, setPlanGuard] = useState<EditorGuard>({
    dirty: false,
    busy: false,
  });
  const updatePlanGuard = useCallback((next: EditorGuard) => {
    setPlanGuard((previous) =>
      previous.dirty === next.dirty && previous.busy === next.busy
        ? previous
        : next,
    );
  }, []);
  const opened = useRef<string | null>(null);
  const inFlight = useRef(false);
  const day = localClock(new Date()).day;
  function leaveSelection() {
    if (targets && targets.length > 1) {
      setSelected(null);
      setError("");
    } else close();
  }
  const flow = useCapacityFlow({
    day,
    today: day,
    events,
    makeId,
    services: capacity,
    applyCapacity: async (command) => {
      if (command.type === "log") {
        if (selected?.kind !== "transition") throw new CapacityEditorBlocked();
        return guardedLog(selected, command);
      }
      return capacity.applyCapacity(command);
    },
    onResult: (result) => {
      setEvents(result?.capacityEvents ?? []);
      setSaved(true);
    },
    onEditorBlocked: () => {
      setSelected(null);
      setError("This reminder is no longer available.");
      void resolve().then(setTargets, () => setTargets([]));
    },
    onClose: leaveSelection,
  });
  const openCapacity = useRef(flow.open);
  useLayoutEffect(() => {
    openCapacity.current = flow.open;
  });
  useEffect(() => {
    const key =
      selected?.kind === "transition"
        ? selected.id + ":" + selected.trigger
        : null;
    if (key && key !== opened.current && !saved) {
      opened.current = key;
      openCapacity.current({ kind: "log" });
    } else if (!key) opened.current = null;
  }, [selected, saved]);

  useEffect(() => {
    let active = true;
    void resolve().then(
      (current) => {
        if (!active) return;
        if (current.length === 1 && current[0].kind === "daily_check_in") {
          openDailyCheckIn(current[0].day, false);
          return;
        }
        setTargets(current);
        setSelected(current.length === 1 ? current[0] : null);
        setError("");
      },
      () => {
        if (active) setError("Reminders could not be checked. Try again.");
      },
    );
    return () => {
      active = false;
    };
  }, [resolve, attempt, openDailyCheckIn]);

  useEffect(() => {
    // Keep visible reminders current without discarding an unsaved plan draft.
    if (selected?.kind === "plan" && (planGuard.dirty || planGuard.busy))
      return;
    let active = true;
    async function refresh() {
      if (AppState.currentState !== "active" || inFlight.current) return;
      try {
        const current = await resolve();
        if (!active) return;
        setTargets(current);
        if (selected && !current.some((item) => sameTarget(item, selected))) {
          setSelected(null);
          setError("This reminder is no longer available.");
        } else if (
          selected?.kind === "transition" &&
          !saved &&
          !opened.current
        ) {
          opened.current = selected.id + ":" + selected.trigger;
          openCapacity.current({ kind: "log" });
        }
      } catch {
        if (active) {
          setTargets([]);
          setSelected(null);
          setError("Reminders could not be checked. Try again.");
        }
      }
    }
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
      else opened.current = null;
    });
    if (selected?.kind === "plan") void refresh();
    const timer = setInterval(() => void refresh(), 30000);
    return () => {
      active = false;
      subscription.remove();
      clearInterval(timer);
    };
  }, [resolve, selected, saved, planGuard.dirty, planGuard.busy]);

  useEffect(() => {
    if (Platform.OS === "web" || !selected || !targets || targets.length <= 1)
      return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (selected.kind === "plan" && (planGuard.dirty || planGuard.busy))
          return false;
        setSelected(null);
        setError("");
        return true;
      },
    );
    return () => subscription.remove();
  }, [selected, targets, planGuard]);

  async function choose(target: ReminderGroupTarget) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const current = await resolve();
      setTargets(current);
      const match = current.find((item) => sameTarget(item, target));
      if (target.kind === "daily_check_in") {
        setSelected(null);
        if (match?.kind === "daily_check_in") openDailyCheckIn(match.day, true);
        else openDailyCheckIn(null, false);
        return;
      }
      setSelected(match ?? null);
      setError(match ? "" : "This reminder is no longer available.");
    } catch {
      if (target.kind === "daily_check_in") openDailyCheckIn(null, false);
      setTargets([]);
      setSelected(null);
      setError("Reminders could not be checked. Try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (selected?.kind === "plan")
    return <>{renderPlan(selected.ref, leaveSelection, updatePlanGuard)}</>;
  if (selected?.kind === "transition") {
    return (
      <Screen>
        <Heading>My capacity now</Heading>
        {saved ? (
          <>
            <Body accessibilityLiveRegion="polite">
              Capacity saved to today’s journal.
            </Body>
            <ActionButton label="Done" onPress={close} />
          </>
        ) : (
          <Body>Choose a capacity level or go back.</Body>
        )}
        {flow.visibleError}
        {flow.overlay}
        {flow.notification}
      </Screen>
    );
  }
  return (
    <Screen>
      <Heading>Reminders</Heading>
      {targets === null && !error ? <Body>Checking reminders…</Body> : null}
      {targets?.length === 0 && !error ? (
        <Body>This reminder is no longer available.</Body>
      ) : null}
      {targets && targets.length > 0 ? (
        <>
          <Body>Choose a current reminder.</Body>
          {targets.map((target) => (
            <SettingsRow
              key={target.kind === "plan" ? target.ref : target.id}
              label={
                target.kind === "plan"
                  ? target.title
                  : target.kind === "daily_check_in"
                    ? "Daily check-in"
                    : target.label || "Capacity reminder"
              }
              description={
                target.kind === "plan"
                  ? "Plan"
                  : target.kind === "daily_check_in"
                    ? "Quick check-in"
                    : "Check capacity"
              }
              disabled={busy}
              onPress={() => void choose(target)}
            />
          ))}
        </>
      ) : null}
      {error ? <Body accessibilityLiveRegion="polite">{error}</Body> : null}
      {error && error !== "This reminder is no longer available." ? (
        <TextAction label="Retry" onPress={() => setAttempt((n) => n + 1)} />
      ) : null}
      <TextAction label="Back" onPress={close} />
    </Screen>
  );
}
