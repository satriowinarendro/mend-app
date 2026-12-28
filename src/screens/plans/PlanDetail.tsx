import React, { useCallback, useEffect, useRef, useState } from "react";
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
import { PlanNoteLinks } from "../notes/PlanNoteLinks";
import { PlanEditor, type EditScope, type EditorGuard } from "./PlanEditor";
import { formatDay, formatTime, repeatLabel } from "./planPresentation";
import { outcomeLabel } from "./PlansScreen";

export interface PlanDetailProps {
  refId: string;
  today: string;
  readOccurrence: (ref: string) => Promise<PlanItem | null>;
  readDay?: (
    day: string,
  ) => Promise<import("../../features/plans/types").PlanDay>;
  edit: (
    ref: string,
    draft: PlanDraft,
    scope: EditScope,
    revision: number,
  ) => Promise<unknown>;
  record: (
    ref: string,
    outcome: PlanOutcome,
    revision: number,
  ) => Promise<unknown>;
  close: () => void;
  onGuardChange?: (guard: EditorGuard) => void;
}

type EditMode = { kind: "edit" | "move"; scope: EditScope };

export function PlanDetail({
  refId,
  today,
  readOccurrence,
  readDay,
  edit,
  record,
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
  const loading =
    !readState || readState.refId !== refId || readState.attempt !== attempt;
  const readError = !loading && !!readState?.error;
  const item = !loading && !readError ? (readState?.item ?? null) : null;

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
    async (draft: PlanDraft) => {
      if (!item || !mode) throw new Error("Plan unavailable");
      await edit(item.ref, draft, mode.scope, item.revision);
      if (mode.kind === "move") {
        close();
        return;
      }
      setMode(null);
      setNotice("Plan saved.");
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
            {item.reminderTime !== null ? (
              <Body>
                Reminder time preference: {formatTime(item.reminderTime)}.
                Notifications are not scheduled yet.
              </Body>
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
