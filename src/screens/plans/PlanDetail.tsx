import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState } from "react-native";
import {
  ActionButton,
  Body,
  Card,
  Heading,
  Screen,
  TextAction,
} from "../../components/ui";
import type {
  PlanDraft,
  PlanItem,
  PlanOutcome,
} from "../../features/plans/types";
import type { Safety } from "../../features/practices/catalog";
import { PlanNoteLinks } from "../notes/PlanNoteLinks";
import { PlanEditor, type EditScope, type EditorGuard } from "./PlanEditor";
import {
  linkedPracticeLabel,
  restrictedPracticeSafety,
} from "./PlanPracticePicker";
import { formatDay, formatTime, repeatLabel } from "./planPresentation";
import { reminderPreview } from "./ReminderPicker";
import { outcomeLabel } from "./PlansScreen";
import {
  performReminderAction,
  refreshReminderDelivery,
  reminderPresentation,
  settleReminderSave,
  type ReminderPresentation,
} from "../../runtime/reminders/reminderUi";

export interface PlanDetailProps {
  refId: string;
  today: string;
  safety?: Safety;
  readOccurrence: (ref: string) => Promise<PlanItem | null>;
  readDay?: (
    day: string,
  ) => Promise<import("../../features/plans/types").PlanDay>;
  edit: (
    ref: string,
    draft: PlanDraft,
    scope: EditScope,
    revision: number,
    activateReminder: boolean,
  ) => Promise<unknown>;
  record: (
    ref: string,
    outcome: PlanOutcome,
    revision: number,
  ) => Promise<unknown>;
  canSnooze?: (ref: string) => Promise<boolean>;
  snooze?: (ref: string, revision: number) => Promise<unknown>;
  close: () => void;
  onGuardChange?: (guard: EditorGuard) => void;
}

type EditMode = { kind: "edit" | "move"; scope: EditScope };

function reminderStatusLabel(
  item: PlanItem,
  presentation: ReminderPresentation | null,
): string {
  const snoozedUntil =
    item.reminderSnoozeInstant === undefined
      ? null
      : new Intl.DateTimeFormat(undefined, {
          weekday: "short",
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
        }).format(new Date(item.reminderSnoozeInstant));
  const when =
    item.reminderOffsetMinutes !== undefined
      ? reminderPreview(
          { kind: "relative", minutes: item.reminderOffsetMinutes },
          item.day,
          item.time,
          item.fixedInstant,
        )
      : item.reminderTime !== null
        ? formatTime(item.reminderTime)
        : null;
  const label = snoozedUntil ?? when ?? "time needs review";
  switch (presentation?.state) {
    case "scheduled":
      return snoozedUntil
        ? `Reminder snoozed until ${label}. Due time stays the same.`
        : `Reminder set for ${label}.`;
    case "paused":
      return `Reminder at ${label} is paused.`;
    case "zone_changed":
      return "The time zone changed. Edit the reminder to review it.";
    case "needs_attention":
      return `Reminder at ${label} needs attention.`;
    case "expired":
      return `Reminder ${label} has passed or was already used.`;
    case "outside_horizon":
      return "Reminder enabled. Open Mend within 30 days of the alert to prepare it.";
    default:
      return `Reminder preference: ${label}. Notifications are not scheduled.`;
  }
}

export function PlanDetail({
  refId,
  today,
  safety = restrictedPracticeSafety,
  readOccurrence,
  readDay,
  edit,
  record,
  canSnooze,
  snooze,
  close,
  onGuardChange,
}: PlanDetailProps) {
  const [readState, setReadState] = useState<{
    refId: string;
    attempt: number;
    item: PlanItem | null;
    error: boolean;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<EditMode | null>(null);
  const [chooseScope, setChooseScope] = useState(false);
  const [confirmation, setConfirmation] = useState<PlanOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const inFlight = useRef(false);
  const [reminder, setReminder] = useState<{
    ref: string;
    revision: number;
    value: ReminderPresentation;
  } | null>(null);
  const [reminderAttempt, setReminderAttempt] = useState(0);
  const [snoozeCheck, setSnoozeCheck] = useState<{
    ref: string;
    revision: number;
    attempt: number;
    available: boolean;
  } | null>(null);
  const loading =
    !readState || readState.refId !== refId || readState.attempt !== attempt;
  const readError = !loading && !!readState?.error;
  const item = !loading && !readError ? (readState?.item ?? null) : null;
  const reminderRef = item?.ref;
  const reminderRevision = item?.revision;
  const presentation =
    reminder &&
    reminder.ref === reminderRef &&
    reminder.revision === reminderRevision
      ? reminder.value
      : null;
  const snoozeAvailable =
    !!snooze &&
    !!snoozeCheck?.available &&
    snoozeCheck.ref === reminderRef &&
    snoozeCheck.revision === reminderRevision &&
    snoozeCheck.attempt === reminderAttempt;

  useEffect(() => {
    if (!canSnooze || !reminderRef || reminderRevision === undefined) return;
    let active = true;
    void canSnooze(reminderRef).then(
      (available) => {
        if (active)
          setSnoozeCheck({
            ref: reminderRef,
            revision: reminderRevision,
            attempt: reminderAttempt,
            available,
          });
      },
      () => {
        // A failed eligibility check must not offer an action that cannot run.
      },
    );
    return () => {
      active = false;
    };
  }, [canSnooze, reminderRef, reminderRevision, reminderAttempt]);

  useEffect(() => {
    if (!reminderRef || reminderRevision === undefined) return;
    let active = true;
    const refresh = () => {
      void reminderPresentation(reminderRef).then(
        (value) => {
          if (active)
            setReminder({
              ref: reminderRef,
              revision: reminderRevision,
              value,
            });
        },
        () => {
          if (active)
            setReminder({
              ref: reminderRef,
              revision: reminderRevision,
              value: { state: "needs_attention", action: null },
            });
        },
      );
    };
    refresh();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        setReminderAttempt((n) => n + 1);
        void refreshReminderDelivery().then(refresh, refresh);
      }
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [reminderRef, reminderRevision, reminderAttempt]);

  async function reviewReminder() {
    if (!presentation?.action || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const done = await performReminderAction(presentation.action);
      if (!done) setError("Reminder permission still needs attention.");
      else setError("");
    } finally {
      inFlight.current = false;
      setBusy(false);
      setReminderAttempt((n) => n + 1);
    }
  }

  async function snoozeReminder() {
    if (!item || !snooze || !snoozeAvailable || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await snooze(item.ref, item.revision);
      await settleReminderSave(item.ref, false);
      setNotice("Reminder snoozed. Due time stays the same.");
    } catch {
      setError("The reminder could not be snoozed. Refresh and try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
      setAttempt((n) => n + 1);
      setReminderAttempt((n) => n + 1);
    }
  }

  useEffect(() => {
    let active = true;
    void readOccurrence(refId).then(
      (value) => {
        if (active) setReadState({ refId, attempt, item: value, error: false });
      },
      () => {
        if (active) setReadState({ refId, attempt, item: null, error: true });
      },
    );
    return () => {
      active = false;
    };
  }, [refId, readOccurrence, attempt]);

  useEffect(() => {
    onGuardChange?.({ dirty: false, busy });
  }, [busy, onGuardChange]);
  useEffect(
    () => () => onGuardChange?.({ dirty: false, busy: false }),
    [onGuardChange],
  );

  const saveEdit = useCallback(
    async (draft: PlanDraft, activateReminder: boolean) => {
      if (!item || !mode) throw new Error("Plan unavailable");
      await edit(item.ref, draft, mode.scope, item.revision, activateReminder);
      const state = await settleReminderSave(item.ref, activateReminder);
      if (mode.kind === "move") {
        close();
        if (
          state === "needs_attention" ||
          state === "zone_changed" ||
          state === "expired" ||
          state === "paused"
        ) {
          Alert.alert(
            "Plan saved. Reminder needs attention.",
            "Open the plan to review its reminder.",
          );
        }
        return;
      }
      setMode(null);
      setNotice(
        state === "needs_attention" ||
          state === "zone_changed" ||
          state === "expired" ||
          state === "paused"
          ? "Plan saved. Reminder needs attention."
          : "Plan saved.",
      );
      setAttempt((n) => n + 1);
    },
    [item, mode, edit, close],
  );

  async function recordOutcome(outcome: PlanOutcome) {
    if (!item || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await record(item.ref, outcome, item.revision);
      setConfirmation(null);
      setNotice("Outcome saved.");
      setAttempt((n) => n + 1);
    } catch {
      setError("The outcome could not be saved. Please try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (mode && item) {
    return (
      <PlanEditor
        key={mode.kind + ":" + mode.scope}
        today={today}
        safety={safety}
        initial={item}
        scope={mode.scope}
        title={mode.kind === "move" ? "Move plan" : "Edit plan"}
        move={mode.kind === "move"}
        readDay={readDay}
        excludeRef={item.ref}
        save={saveEdit}
        cancel={() => setMode(null)}
        onGuardChange={onGuardChange}
      />
    );
  }
  return (
    <Screen>
      {loading ? <Body>Loading plan…</Body> : null}
      {readError ? (
        <Card>
          <Body accessibilityLiveRegion="polite">
            Plan details could not be loaded.
          </Body>
          <ActionButton
            label="Retry"
            onPress={() => setAttempt((n) => n + 1)}
          />
        </Card>
      ) : null}
      {!loading && !readError && !item ? (
        <Body>This plan is unavailable.</Body>
      ) : null}
      {!loading && !readError && item ? (
        <>
          <Heading>{item.title}</Heading>
          <Card>
            <Body>{item.day ? formatDay(item.day) : "Later"}</Body>
            {item.day ? (
              <Body>
                {item.timeNeedsReview
                  ? "Time needs review"
                  : item.time === null
                    ? "Anytime"
                    : formatTime(item.time)}
              </Body>
            ) : null}
            {item.fixedZone &&
            item.fixedZone !==
              Intl.DateTimeFormat().resolvedOptions().timeZone ? (
              <Body>Due time uses {item.fixedZone}.</Body>
            ) : null}
            <Body>
              {repeatLabel(item.weekdays)}
              {item.promise ? " · Promised" : ""}
            </Body>
            <Body>
              Linked practice: {linkedPracticeLabel(item.practiceId, safety)}
            </Body>
            {item.reminderTime !== null ||
            item.reminderOffsetMinutes !== undefined ? (
              <>
                <Body>{reminderStatusLabel(item, presentation)}</Body>
                {snoozeAvailable ? (
                  <TextAction
                    label="Snooze reminder by 10 min"
                    disabled={busy}
                    onPress={() => void snoozeReminder()}
                  />
                ) : null}
                {presentation?.action ? (
                  <TextAction
                    label={
                      presentation.action === "retry"
                        ? "Retry reminder"
                        : "Review permission"
                    }
                    disabled={busy}
                    onPress={() => void reviewReminder()}
                  />
                ) : null}
              </>
            ) : null}
            {item.outcome ? (
              <Body>Outcome: {outcomeLabel(item.outcome)}</Body>
            ) : (
              <Body>No outcome recorded.</Body>
            )}
          </Card>
          <PlanNoteLinks planId={item.planId} />
          {notice ? (
            <Body accessibilityLiveRegion="polite">{notice}</Body>
          ) : null}
          {error ? <Body accessibilityLiveRegion="polite">{error}</Body> : null}
          {!item.outcome ? (
            confirmation ? (
              <Card>
                <Body>
                  Record {outcomeLabel(confirmation).toLowerCase()} for this
                  occurrence?
                </Body>
                <ActionButton
                  label="Confirm outcome"
                  disabled={busy}
                  onPress={() => void recordOutcome(confirmation)}
                />
                <TextAction
                  label="Go back"
                  disabled={busy}
                  onPress={() => {
                    setConfirmation(null);
                    setError("");
                  }}
                />
              </Card>
            ) : chooseScope ? (
              <Card>
                <Body>Which occurrences should change?</Body>
                <ActionButton
                  label="This occurrence"
                  onPress={() => {
                    setChooseScope(false);
                    setMode({ kind: "edit", scope: "this" });
                  }}
                />
                <ActionButton
                  label="This and future occurrences"
                  onPress={() => {
                    setChooseScope(false);
                    setMode({ kind: "edit", scope: "future" });
                  }}
                />
                <TextAction
                  label="Cancel"
                  onPress={() => setChooseScope(false)}
                />
              </Card>
            ) : (
              <>
                <ActionButton
                  label="Mark kept"
                  disabled={busy}
                  onPress={() => void recordOutcome("kept")}
                />
                <TextAction
                  label="Mark missed"
                  disabled={busy}
                  onPress={() => setConfirmation("missed")}
                />
                <TextAction
                  label="Mark changed"
                  disabled={busy}
                  onPress={() => setConfirmation("changed")}
                />
                <TextAction
                  label="Move"
                  disabled={busy}
                  onPress={() => setMode({ kind: "move", scope: "this" })}
                />
                <TextAction
                  label="Edit"
                  disabled={busy}
                  onPress={() =>
                    item.weekdays.length
                      ? setChooseScope(true)
                      : setMode({ kind: "edit", scope: "this" })
                  }
                />
                <TextAction
                  label="Cancel plan"
                  disabled={busy}
                  onPress={() => setConfirmation("cancelled")}
                />
              </>
            )
          ) : null}
        </>
      ) : null}
      <TextAction label="Back" disabled={busy} onPress={close} />
    </Screen>
  );
}
