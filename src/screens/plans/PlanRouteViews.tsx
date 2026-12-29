import React, { useCallback, useRef, useState } from "react";
import { Alert } from "react-native";
import { Stack, usePreventRemove, useRouter } from "expo-router";
import * as Crypto from "expo-crypto";
import { localClock, safetyForState } from "../../features/today/rules";
import { useM1 } from "../../runtime/M1Provider";
import { requirePlanDay } from "../../features/plans/rules";
import type { PlanDraft, PlanOutcome } from "../../features/plans/types";
import {
  createPlan,
  canSnoozePlanReminder,
  editPlan,
  readPlanDay,
  readPlanOccurrence,
  recordPlanOutcome,
  snoozePlanReminder,
} from "../../storage/planRepository";
import { PlanEditor, type EditScope, type EditorGuard } from "./PlanEditor";
import { PlanDetail } from "./PlanDetail";
import { isPlanSourceNote } from "../../storage/noteRepository";
import { ActionButton, Body, Heading, Screen } from "../../components/ui";
import { settleReminderSave } from "../../runtime/reminders/reminderUi";

const clearGuard: EditorGuard = { dirty: false, busy: false };

function usePlanExit(onClose?: () => void) {
  const router = useRouter();
  const [guard, setGuard] = useState(clearGuard);
  const disablePrevention = usePreventRemove(
    guard.dirty || guard.busy,
    ({ repeat }) => {
      if (guard.busy) return;
      Alert.alert(
        "Discard changes?",
        "Your unsaved changes will be lost.",
        [
          { text: "Keep editing", style: "cancel" },
          {
            text: "Discard changes",
            style: "destructive",
            onPress: () => {
              setGuard(clearGuard);
              repeat();
            },
          },
        ],
        { cancelable: true },
      );
    },
  );
  const close = useCallback(() => {
    setGuard(clearGuard);
    disablePrevention();
    if (onClose) onClose();
    else if (router.canGoBack()) router.back();
    else router.replace("/today");
  }, [disablePrevention, router, onClose]);
  return { close, setGuard };
}

// A failed or interrupted write can be retried with the same command identifier.
function usePlanCommands() {
  const pending = useRef(new Map<string, string>());
  return useCallback(
    async <T,>(
      payload: unknown,
      run: (intentId: string) => Promise<T>,
    ): Promise<T> => {
      const key = JSON.stringify(payload);
      let id = pending.current.get(key);
      if (!id) {
        id = Crypto.randomUUID();
        pending.current.set(key, id);
      }
      const result = await run(id);
      pending.current.delete(key);
      return result;
    },
    [],
  );
}

export function PlanCaptureView({
  requestedDay,
  sourceNoteId,
}: {
  requestedDay?: string;
  sourceNoteId?: string;
}) {
  const { close, setGuard } = usePlanExit();
  const { state } = useM1();
  const safety = safetyForState(state, new Date());
  const command = usePlanCommands();
  const today = localClock(new Date()).day;
  let day = today;
  try {
    if (requestedDay) day = requirePlanDay(requestedDay);
  } catch {
    /* Use today for an invalid route date. */
  }
  const initial: PlanDraft = {
    title: "",
    day,
    time: null,
    weekdays: [],
    promise: false,
    reminderTime: null,
  };
  async function save(draft: PlanDraft, activateReminder: boolean) {
    const item = await command(
      ["create", draft, sourceNoteId, activateReminder],
      (id) => createPlan(draft, id, sourceNoteId, activateReminder),
    );
    const state = await settleReminderSave(item.ref, activateReminder);
    close();
    if (
      state === "needs_attention" ||
      state === "zone_changed" ||
      state === "expired" ||
      state === "paused"
    ) {
      Alert.alert(
        "Plan saved. Reminder needs attention.",
        state === "paused"
          ? "Reminders are paused. You can review the plan later."
          : "Open the plan to review its reminder.",
      );
    }
  }
  return (
    <>
      <Stack.Screen options={{ title: "Plan something" }} />
      {sourceNoteId ? (
        <PlanSourceGate sourceNoteId={sourceNoteId} close={close}>
          <PlanEditor
            today={today}
            safety={safety}
            initial={initial}
            sourceLinked
            readDay={readPlanDay}
            save={save}
            cancel={close}
            onGuardChange={setGuard}
          />
        </PlanSourceGate>
      ) : (
        <PlanEditor
          today={today}
          safety={safety}
          initial={initial}
          readDay={readPlanDay}
          save={save}
          cancel={close}
          onGuardChange={setGuard}
        />
      )}
    </>
  );
}

// A source is an opaque ID. The plan draft never receives the note's text.
function PlanSourceGate({
  sourceNoteId,
  close,
  children,
}: React.PropsWithChildren<{ sourceNoteId: string; close: () => void }>) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    id: string;
    attempt: number;
    status: "ready" | "unavailable" | "failed";
  } | null>(null);
  const validId =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      sourceNoteId,
    );
  React.useEffect(() => {
    let active = true;
    if (!validId) return;
    void attempt;
    void isPlanSourceNote(sourceNoteId).then(
      (available) => {
        if (active)
          setResult({
            id: sourceNoteId,
            attempt,
            status: available ? "ready" : "unavailable",
          });
      },
      () => {
        if (active) setResult({ id: sourceNoteId, attempt, status: "failed" });
      },
    );
    return () => {
      active = false;
    };
  }, [sourceNoteId, validId, attempt]);
  const status = !validId
    ? "unavailable"
    : result?.id === sourceNoteId && result.attempt === attempt
      ? result.status
      : "loading";
  if (status === "ready") return children;
  return (
    <Screen>
      <Heading>
        {status === "loading" ? "Loading plan…" : "Source note unavailable"}
      </Heading>
      {status === "failed" ? (
        <ActionButton
          label="Retry"
          onPress={() => setAttempt((value) => value + 1)}
        />
      ) : null}
      {status !== "loading" ? (
        <ActionButton label="Back" onPress={close} />
      ) : null}
    </Screen>
  );
}

export function PlanDetailView({
  refId,
  onClose,
  onGuardChange,
}: {
  refId?: string;
  onClose?: () => void;
  onGuardChange?: (guard: EditorGuard) => void;
}) {
  const { close, setGuard } = usePlanExit(onClose);
  const { state } = useM1();
  const safety = safetyForState(state, new Date());
  const updateGuard = useCallback(
    (guard: EditorGuard) => {
      setGuard(guard);
      onGuardChange?.(guard);
    },
    [onGuardChange, setGuard],
  );
  const command = usePlanCommands();
  const today = localClock(new Date()).day;
  const edit = useCallback(
    (
      ref: string,
      draft: PlanDraft,
      scope: EditScope,
      revision: number,
      activateReminder: boolean,
    ) =>
      command(["edit", ref, draft, scope, revision, activateReminder], (id) =>
        editPlan(ref, draft, scope, revision, id, activateReminder),
      ),
    [command],
  );
  const record = useCallback(
    (ref: string, outcome: PlanOutcome, revision: number) =>
      command(["outcome", ref, outcome, revision], (id) =>
        recordPlanOutcome(ref, outcome, revision, id),
      ),
    [command],
  );
  const snooze = useCallback(
    (ref: string, revision: number) =>
      command(["snooze", ref, revision], (id) =>
        snoozePlanReminder(ref, revision, id),
      ),
    [command],
  );
  // Occurrence references contain only a generated UUID and an ISO date or "later".
  const validRef =
    typeof refId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}~(?:\d{4}-\d{2}-\d{2}|later)$/i.test(
      refId,
    );
  return (
    <>
      {!onClose ? <Stack.Screen options={{ title: "Plan details" }} /> : null}
      {validRef ? (
        <PlanDetail
          refId={refId}
          today={today}
          safety={safety}
          readOccurrence={readPlanOccurrence}
          readDay={readPlanDay}
          edit={edit}
          record={record}
          canSnooze={canSnoozePlanReminder}
          snooze={snooze}
          close={close}
          onGuardChange={updateGuard}
        />
      ) : (
        <Screen>
          <Heading>Plan unavailable</Heading>
          <Body>This plan could not be found.</Body>
          <ActionButton label="Back" onPress={close} />
        </Screen>
      )}
    </>
  );
}
