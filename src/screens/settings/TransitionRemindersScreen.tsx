import React, { useEffect, useState } from "react";
import {
  AppState,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import {
  FormTextInput as TextInput,
  KeyboardViewport,
  useSheetInsets,
  useSheetScroll,
} from "../../components/layout";
import {
  ActionButton,
  Body,
  Card,
  Heading,
  Screen,
  TextAction,
} from "../../components/ui";
import type {
  TransitionReminder,
  TransitionReminderDraft,
} from "../../storage/transitionReminderRepository";
import type {
  ReminderAction,
  ReminderPresentation,
} from "../../runtime/reminders/reminderUi";
import { PlanPickerDialog } from "../plans/PlanPickerDialog";
import {
  formatTime,
  inputTime,
  parseTime,
  repeatLabel,
} from "../plans/planPresentation";
import { colors, fonts, radius, spacing } from "../../theme";
import { SettingsRow } from "./ReminderSettingsScreen";

const repeats = [
  { label: "Weekdays", days: [1, 2, 3, 4, 5] },
  { label: "Every day", days: [0, 1, 2, 3, 4, 5, 6] },
  { label: "Weekends", days: [0, 6] },
];

type EditValue = {
  label: string;
  time: string;
  weekdays: number[];
  enabled: boolean;
};
type Existing = Pick<TransitionReminder, "id" | "revision">;

function repeatName(days: number[]) {
  return (
    repeats.find(
      (item) =>
        item.days.join(",") === [...days].sort((a, b) => a - b).join(","),
    )?.label ?? repeatLabel(days)
  );
}

function TransitionEditor({
  initial,
  close,
  save,
  remove,
}: {
  initial: TransitionReminder | null;
  close: () => void;
  save: (
    draft: TransitionReminderDraft,
    existing: Existing | undefined,
    enable: boolean,
    reviewConfirmed?: boolean,
  ) => Promise<void>;
  remove: (existing: Existing) => Promise<void>;
}) {
  const insets = useSheetInsets();
  const { attach, onScroll, onScrollBy, getViewport } = useSheetScroll();
  const [baseline] = useState<EditValue>(() =>
    initial
      ? {
          label: initial.label,
          time: inputTime(initial.minute),
          weekdays: initial.weekdays,
          enabled: initial.enabled,
        }
      : { label: "", time: "", weekdays: [], enabled: false },
  );
  const [form, setForm] = useState(baseline);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [picker, setPicker] = useState(false);
  const [confirm, setConfirm] = useState<"discard" | "remove" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const existing = initial
    ? { id: initial.id, revision: initial.revision }
    : undefined;

  function patch(changes: Partial<EditValue>) {
    setForm((value) => ({ ...value, ...changes }));
    setError("");
  }
  function requestClose() {
    if (busy) return;
    if (confirm) setConfirm(null);
    else if (JSON.stringify(form) !== JSON.stringify(baseline))
      setConfirm("discard");
    else close();
  }
  async function submit() {
    if (busy) return;
    const minute = parseTime(form.time);
    if (
      !form.label.trim() ||
      minute === null ||
      minute === undefined ||
      !form.weekdays.length
    ) {
      setError("Enter a label, choose a time and select repeat days.");
      return;
    }
    setBusy(true);
    try {
      await save(
        {
          label: form.label.trim(),
          minute,
          weekdays: form.weekdays,
          enabled: form.enabled,
        },
        existing,
        form.enabled && (!baseline.enabled || reviewConfirmed),
        reviewConfirmed,
      );
      close();
    } catch {
      setError(
        "The reminder could not be saved. Your changes are still here. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function deleteReminder() {
    if (!existing || busy) return;
    setBusy(true);
    try {
      await remove(existing);
      close();
    } catch {
      setError("The reminder could not be removed. Try again.");
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      statusBarTranslucent
      navigationBarTranslucent
      visible
      transparent
      animationType="slide"
      onRequestClose={requestClose}
    >
      <KeyboardViewport onScrollBy={onScrollBy} getViewport={getViewport}>
        <View style={[styles.backdrop, insets.backdrop]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close transition editor"
            onPress={requestClose}
            style={StyleSheet.absoluteFill}
          />
          <View accessibilityViewIsModal style={[styles.sheet, insets.sheet]}>
            <ScrollView
              ref={attach}
              onScroll={onScroll}
              scrollEventThrottle={16}
              keyboardShouldPersistTaps="handled"
              contentInsetAdjustmentBehavior="never"
              contentContainerStyle={styles.content}
            >
              <View style={styles.header}>
                <Heading>{initial ? "Edit reminder" : "Add reminder"}</Heading>
                <TextAction
                  label="Close"
                  onPress={requestClose}
                  disabled={busy}
                />
              </View>
              <Text style={styles.label}>Label</Text>
              <TextInput
                accessibilityLabel="Label"
                value={form.label}
                maxLength={45}
                editable={!busy}
                onChangeText={(label) => patch({ label })}
                placeholder="For example, after work"
                placeholderTextColor={colors.muted}
                style={styles.input}
              />
              <Text style={styles.label}>Time</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Time"
                accessibilityValue={{
                  text: form.time
                    ? formatTime(parseTime(form.time)!)
                    : "Choose a time",
                }}
                disabled={busy}
                onPress={() => {
                  Keyboard.dismiss();
                  setPicker(true);
                }}
                style={({ pressed }) => [
                  styles.input,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.value}>
                  {form.time
                    ? formatTime(parseTime(form.time)!)
                    : "Choose a time"}
                </Text>
              </Pressable>
              {picker ? (
                <PlanPickerDialog
                  mode="time"
                  value={form.time || "12:00"}
                  onDismiss={() => setPicker(false)}
                  onConfirm={(time) => {
                    patch({ time });
                    setPicker(false);
                  }}
                />
              ) : null}
              <Text style={styles.label}>Repeat</Text>
              {repeats.map((option) => {
                const selected = repeatName(form.weekdays) === option.label;
                return (
                  <Pressable
                    key={option.label}
                    accessibilityRole="radio"
                    accessibilityLabel={option.label}
                    accessibilityState={{ checked: selected, disabled: busy }}
                    aria-checked={selected}
                    disabled={busy}
                    onPress={() => patch({ weekdays: option.days })}
                    style={({ pressed }) => [
                      styles.option,
                      selected && styles.selected,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.value}>
                      {selected ? "✓ " : ""}
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
              {form.weekdays.length > 0 &&
              !repeats.some(
                (option) => option.label === repeatName(form.weekdays),
              ) ? (
                <Body>Current days: {repeatName(form.weekdays)}</Body>
              ) : null}
              <Pressable
                accessibilityRole="switch"
                accessibilityLabel="Enabled"
                accessibilityState={{ checked: form.enabled, disabled: busy }}
                disabled={busy}
                onPress={() => patch({ enabled: !form.enabled })}
                style={styles.header}
              >
                <Text style={styles.label}>Enabled</Text>
                <View
                  pointerEvents="none"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <Switch
                    accessible={false}
                    value={form.enabled}
                    trackColor={{ true: colors.action, false: colors.border }}
                  />
                </View>
              </Pressable>
              {initial?.reminderReviewRequired ? (
                <>
                  <Body>Imported reminders stay off until reviewed.</Body>
                  <TextAction
                    label={
                      reviewConfirmed ? "Keep reminder off" : "Resume reminder"
                    }
                    disabled={busy}
                    onPress={() => setReviewConfirmed(!reviewConfirmed)}
                  />
                </>
              ) : null}
              {error ? (
                <Body accessibilityLiveRegion="polite">{error}</Body>
              ) : null}
              {confirm === "discard" ? (
                <Card>
                  <Body>Discard your changes?</Body>
                  <ActionButton label="Discard changes" onPress={close} />
                  <TextAction
                    label="Keep editing"
                    onPress={() => setConfirm(null)}
                  />
                </Card>
              ) : confirm === "remove" ? (
                <Card>
                  <Body>
                    Remove this reminder? Saved capacity entries stay intact.
                  </Body>
                  <ActionButton
                    label="Confirm removal"
                    onPress={() => void deleteReminder()}
                    disabled={busy}
                  />
                  <TextAction
                    label="Cancel removal"
                    onPress={() => setConfirm(null)}
                    disabled={busy}
                  />
                </Card>
              ) : (
                <>
                  <ActionButton
                    label={busy ? "Saving…" : "Save reminder"}
                    onPress={() => void submit()}
                    disabled={busy}
                  />
                  {existing ? (
                    <TextAction
                      label="Remove reminder"
                      onPress={() => setConfirm("remove")}
                      disabled={busy}
                    />
                  ) : null}
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardViewport>
    </Modal>
  );
}

function statusLabel(presentation: ReminderPresentation | null) {
  switch (presentation?.state) {
    case "scheduled":
      return "Scheduled";
    case "paused":
      return "Paused";
    case "zone_changed":
      return "Time zone changed";
    case "needs_attention":
      return "Needs attention";
    case "expired":
      return "No upcoming reminder";
    case "outside_horizon":
      return "Open Mend to prepare the next reminder";
    case "dormant":
      return "Not scheduled";
    default:
      return "Checking delivery…";
  }
}

export function TransitionRemindersScreen({
  list,
  save,
  remove,
  settle,
  readPresentation,
  review,
  back,
}: {
  list: () => Promise<TransitionReminder[]>;
  save: (
    draft: TransitionReminderDraft,
    existing?: Existing,
    reviewConfirmed?: boolean,
  ) => Promise<TransitionReminder>;
  remove: (existing: Existing) => Promise<void>;
  settle: (id: string, requestPermission: boolean) => Promise<unknown>;
  readPresentation: (id: string) => Promise<ReminderPresentation>;
  review: (action: ReminderAction) => Promise<boolean>;
  back: () => void;
}) {
  const [items, setItems] = useState<TransitionReminder[] | null>(null);
  const [statuses, setStatuses] = useState<
    Record<string, ReminderPresentation>
  >({});
  const [editing, setEditing] = useState<TransitionReminder | "new" | null>(
    null,
  );
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  useEffect(() => {
    let active = true;
    void list()
      .then(async (rows) => {
        const entries = await Promise.all(
          rows
            .filter((row) => row.enabled)
            .map(
              async (row) => [row.id, await readPresentation(row.id)] as const,
            ),
        );
        if (active) {
          setItems(rows);
          setStatuses(Object.fromEntries(entries));
          setError("");
        }
      })
      .catch(() => {
        if (active)
          setError("Capacity reminders could not be loaded. Try again.");
      });
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") setAttempt((n) => n + 1);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [list, readPresentation, attempt]);
  async function saveItem(
    draft: TransitionReminderDraft,
    existing: Existing | undefined,
    enable: boolean,
    reviewConfirmed?: boolean,
  ) {
    const item = reviewConfirmed
      ? await save(draft, existing, true)
      : await save(draft, existing);
    setFeedback("");
    // The schedule is already saved. A permission or scheduling failure stays visible in its status.
    try {
      await settle(item.id, enable);
    } catch {
      setFeedback("Reminder saved. Delivery needs attention.");
    }
    setAttempt((n) => n + 1);
  }
  async function removeItem(existing: Existing) {
    await remove(existing);
    setFeedback("");
    setAttempt((n) => n + 1);
  }
  async function reviewItem(action: ReminderAction) {
    setFeedback("");
    try {
      if (!(await review(action)))
        setFeedback("Reminder access still needs attention.");
    } catch {
      setFeedback("Reminder access could not be reviewed.");
    } finally {
      setAttempt((n) => n + 1);
    }
  }
  return (
    <Screen>
      <Heading>Capacity reminders</Heading>
      <Body>
        Choose when to pause and notice your capacity. Each reminder is private
        and optional.
      </Body>
      {items === null && !error ? <Body>Loading reminders…</Body> : null}
      {items?.length === 0 ? <Body>No reminders set.</Body> : null}
      {items?.map((item) => (
        <View key={item.id} style={styles.item}>
          <SettingsRow
            label={item.label || "Transition reminder"}
            description={`${formatTime(item.minute)} · ${repeatName(item.weekdays)} · ${item.enabled ? statusLabel(statuses[item.id] ?? null) : "Off"}`}
            onPress={() => setEditing(item)}
          />
          {item.enabled && statuses[item.id]?.action ? (
            <TextAction
              label="Review reminder access"
              onPress={() => void reviewItem(statuses[item.id].action!)}
            />
          ) : null}
        </View>
      ))}
      {error ? <Body accessibilityLiveRegion="polite">{error}</Body> : null}
      {feedback ? (
        <Body accessibilityLiveRegion="polite">{feedback}</Body>
      ) : null}
      {error ? (
        <TextAction
          label="Refresh reminders"
          onPress={() => setAttempt((n) => n + 1)}
        />
      ) : null}
      <ActionButton label="Add reminder" onPress={() => setEditing("new")} />
      <TextAction label="Back" onPress={back} />
      {editing ? (
        <TransitionEditor
          key={editing === "new" ? "new" : editing.id}
          initial={editing === "new" ? null : editing}
          close={() => setEditing(null)}
          save={saveItem}
          remove={removeItem}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0, 0, 0, 0.45)",
  },
  sheet: {
    maxHeight: "94%",
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.base,
  },
  content: { gap: spacing.md, paddingBottom: spacing.base },
  header: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  label: { fontFamily: fonts.strong, color: colors.text, fontSize: 16 },
  value: { fontFamily: fonts.body, color: colors.text, fontSize: 16 },
  input: {
    minHeight: 48,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  option: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: spacing.base,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  selected: { backgroundColor: colors.mint, borderColor: colors.action },
  pressed: { opacity: 0.72 },
  item: { gap: spacing.xs },
});
