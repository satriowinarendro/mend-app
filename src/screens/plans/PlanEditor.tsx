import React, { useEffect, useRef, useState } from "react";
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { FormTextInput as TextInput } from "../../components/layout";
import type { TextInputInstance } from "react-native";
import { SymbolView } from "expo-symbols";
import {
  ActionButton,
  Body,
  Card,
  Heading,
  Screen,
  TextAction,
} from "../../components/ui";
import {
  addPlanDays,
  cleanPlanDraft,
  localPlanInstant,
  planWeekday,
  requirePlanDay,
} from "../../features/plans/rules";
import type { PlanDay, PlanDraft, PlanItem } from "../../features/plans/types";
import type { Safety } from "../../features/practices/catalog";
import { colors, fonts, radius, spacing } from "../../theme";
import { PlanPickerDialog } from "./PlanPickerDialog";
import {
  PlanPracticePicker,
  restrictedPracticeSafety,
} from "./PlanPracticePicker";
import {
  ReminderPicker,
  reminderChoiceLabel,
  reminderPreview,
  type ReminderChoice,
} from "./ReminderPicker";
import {
  formatDay,
  formatTime,
  inputTime,
  parseTime,
  weekdays,
} from "./planPresentation";

export type EditorGuard = { dirty: boolean; busy: boolean };
export type EditScope = "this" | "future";

interface FormValue {
  title: string;
  dated: boolean;
  day: string;
  time: string;
  repeat: boolean;
  weekdays: number[];
  promise: boolean;
  practiceId: string | null;
  reminder: ReminderChoice;
}

type FieldName = "title" | "day" | "time" | "reminder" | "repeat";

export interface PlanEditorProps {
  today: string;
  initial?: PlanDraft &
    Partial<
      Pick<PlanItem, "fixedInstant" | "fixedZone" | "reminderReviewRequired">
    >;
  scope?: EditScope;
  title?: string;
  move?: boolean;
  sourceLinked?: boolean;
  safety?: Safety;
  readDay?: (day: string) => Promise<PlanDay>;
  excludeRef?: string;
  save: (draft: PlanDraft, activateReminder: boolean) => Promise<void>;
  cancel: () => void;
  onGuardChange?: (guard: EditorGuard) => void;
}

function formFrom(today: string, initial?: PlanDraft): FormValue {
  return {
    title: initial?.title ?? "",
    dated: initial ? initial.day !== null : true,
    day: initial?.day ?? today,
    time: inputTime(initial?.time ?? null),
    repeat: !!initial?.weekdays.length,
    weekdays: [...(initial?.weekdays ?? [])].sort((a, b) => a - b),
    promise: initial?.promise ?? false,
    practiceId: initial?.practiceId ?? null,
    reminder:
      initial?.reminderOffsetMinutes !== undefined
        ? { kind: "relative", minutes: initial.reminderOffsetMinutes }
        : initial?.reminderTime != null
          ? { kind: "legacy", time: initial.reminderTime }
          : { kind: "none" },
  };
}

function validDay(day: string) {
  try {
    requirePlanDay(day);
    return true;
  } catch {
    return false;
  }
}

function firstRepeatDay(day: string, weekdays: number[]): string {
  let next = day;
  while (!weekdays.includes(planWeekday(next))) next = addPlanDays(next, 1);
  return next;
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  disabled,
  inputRef,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  disabled?: boolean;
  inputRef?: React.Ref<TextInputInstance>;
  error?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        accessibilityHint={error || undefined}
        autoCapitalize={label === "Plan title" ? "sentences" : "none"}
        autoCorrect={label === "Plan title"}
        editable={!disabled}
        keyboardType="default"
        maxLength={maxLength}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={styles.input}
        value={value}
      />
      {error ? <FieldError message={error} /> : null}
    </View>
  );
}

function FieldError({ message }: { message: string }) {
  return (
    <Text accessibilityLiveRegion="polite" style={styles.error}>
      {message}
    </Text>
  );
}

function PickerField({
  label,
  value,
  mode,
  disabled,
  error,
  onPress,
}: {
  label: string;
  value: string;
  mode: "date" | "time";
  disabled: boolean;
  error?: string;
  onPress: () => void;
}) {
  const icon =
    mode === "date"
      ? ({
          ios: "calendar",
          android: "calendar_today",
          web: "calendar_today",
        } as const)
      : ({ ios: "clock", android: "schedule", web: "schedule" } as const);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: value }}
        accessibilityHint={error || `Choose a ${mode}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.input,
          styles.pickerField,
          pressed && styles.pressed,
        ]}
      >
        <Text style={styles.pickerValue}>{value}</Text>
        <SymbolView
          name={icon}
          size={22}
          tintColor={colors.action}
          accessible={false}
          importantForAccessibility="no"
        />
      </Pressable>
      {error ? <FieldError message={error} /> : null}
    </View>
  );
}

function Toggle({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
    >
      <Text style={styles.label}>{label}</Text>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Switch
          accessible={false}
          value={value}
          trackColor={{ true: colors.action, false: colors.border }}
        />
      </View>
    </Pressable>
  );
}

export function PlanEditor({
  today,
  initial,
  scope,
  title = "Plan something",
  move = false,
  sourceLinked = false,
  safety = restrictedPracticeSafety,
  readDay,
  excludeRef,
  save,
  cancel,
  onGuardChange,
}: PlanEditorProps) {
  const [baseline] = useState(() => formFrom(today, initial));
  const [form, setForm] = useState(baseline);
  const [error, setError] = useState("");
  const [errorField, setErrorField] = useState<FieldName | null>(null);
  const [busy, setBusy] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [relativeSelected, setRelativeSelected] = useState(false);
  const [resumeReviewed, setResumeReviewed] = useState(false);
  const [picker, setPicker] = useState<"date" | "time" | null>(null);
  const [conflict, setConflict] = useState<{
    draft: PlanDraft;
    day: string;
  } | null>(null);
  const inFlight = useRef(false);
  const titleRef = useRef<TextInputInstance>(null);
  const dirty =
    JSON.stringify(form) !== JSON.stringify(baseline) ||
    relativeSelected ||
    resumeReviewed;
  const fixedRepeat = scope === "this" && !!initial?.weekdays.length;

  useEffect(() => {
    onGuardChange?.({ dirty, busy });
  }, [dirty, busy, onGuardChange]);
  useEffect(
    () => () => onGuardChange?.({ dirty: false, busy: false }),
    [onGuardChange],
  );

  function patch(changes: Partial<FormValue>) {
    setForm((current) => ({ ...current, ...changes }));
    setError("");
    setErrorField(null);
    setConflict(null);
    setDiscard(false);
  }
  function fail(message: string, field: FieldName) {
    setError(message);
    setErrorField(field);
    if (field === "title") titleRef.current?.focus();
  }
  function makeDraft(): PlanDraft | null {
    if (!form.title.trim()) {
      fail("Enter a plan title.", "title");
      return null;
    }
    if (form.dated && !validDay(form.day.trim())) {
      fail("Enter a valid date as YYYY-MM-DD.", "day");
      return null;
    }
    const time = form.dated ? parseTime(form.time) : null;
    // Keep the choice while editing, then remove it on save if its anchor is gone.
    const choice =
      !form.dated || (form.reminder.kind === "relative" && time === null)
        ? { kind: "none" as const }
        : form.reminder;
    const reminder = choice.kind === "legacy" ? choice.time : null;
    const offset = choice.kind === "relative" ? choice.minutes : undefined;
    if (time === undefined) {
      fail(
        "Enter a due time as HH:MM from 00:00 to 23:59, or leave it blank.",
        "time",
      );
      return null;
    }
    if (choice.kind !== "none" && !form.dated) {
      fail("Set a date or choose No reminder.", "reminder");
      return null;
    }
    if (offset !== undefined && time === null) {
      fail("Set a due time or choose No reminder.", "reminder");
      return null;
    }
    if (form.repeat && !form.weekdays.length) {
      fail("Choose at least one day to repeat.", "repeat");
      return null;
    }
    const day = form.dated ? form.day.trim() : null;
    let firstDay = day;
    if (day && form.repeat && scope === undefined) {
      try {
        firstDay = firstRepeatDay(day, form.weekdays);
      } catch {
        fail(
          "Choose a start date with a repeat day in the supported date range.",
          "day",
        );
        return null;
      }
    }
    const preserveFixed =
      initial?.fixedInstant !== undefined &&
      !!initial.fixedZone &&
      day === initial.day &&
      time === initial.time &&
      (!form.repeat || scope === "this");
    if (
      day &&
      time !== null &&
      !preserveFixed &&
      localPlanInstant(day, time) === null
    ) {
      fail(
        "This due time does not occur on that local date. Choose another time.",
        "time",
      );
      return null;
    }
    const preserveLegacy =
      reminder !== null &&
      day === initial?.day &&
      reminder === initial.reminderTime;
    if (
      day &&
      reminder !== null &&
      !preserveLegacy &&
      localPlanInstant(day, reminder) === null
    ) {
      fail(
        "This reminder time does not occur on that local date. Choose another time.",
        "reminder",
      );
      return null;
    }
    if (
      firstDay &&
      firstDay !== day &&
      time !== null &&
      localPlanInstant(firstDay, time) === null
    ) {
      fail(
        "The first repeat has no due time at this local hour. Choose another time.",
        "time",
      );
      return null;
    }
    if (
      firstDay &&
      firstDay !== day &&
      reminder !== null &&
      localPlanInstant(firstDay, reminder) === null
    ) {
      fail(
        "The first repeat has no reminder time at this local hour. Choose another time.",
        "reminder",
      );
      return null;
    }
    try {
      return cleanPlanDraft(
        {
          title: form.title,
          day,
          time,
          weekdays: form.repeat ? form.weekdays : [],
          promise: form.promise,
          ...(form.practiceId === null ? {} : { practiceId: form.practiceId }),
          reminderTime: reminder,
          ...(offset !== undefined ? { reminderOffsetMinutes: offset } : {}),
        },
        preserveFixed,
        preserveLegacy,
        true,
      );
    } catch {
      setError("Check the plan details and try again.");
      return null;
    }
  }
  async function submit(keepTime = false) {
    if (inFlight.current) return;
    const draft = keepTime && conflict ? conflict.draft : makeDraft();
    if (!draft) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setErrorField(null);
    try {
      if (
        !keepTime &&
        readDay &&
        draft.day !== null &&
        draft.time !== null &&
        (draft.day !== initial?.day || draft.time !== initial?.time)
      ) {
        const conflictDay =
          draft.weekdays.length && scope === undefined
            ? firstRepeatDay(draft.day, draft.weekdays)
            : draft.day;
        const day = await readDay(conflictDay);
        const occupied = day.items.some(
          (item) =>
            item.ref !== excludeRef &&
            item.outcome === null &&
            item.time === draft.time,
        );
        if (occupied) {
          setConflict({ draft, day: conflictDay });
          return;
        }
      }
      await save(
        draft,
        initial?.reminderReviewRequired
          ? resumeReviewed &&
              (draft.reminderOffsetMinutes !== undefined ||
                draft.reminderTime !== null)
          : relativeSelected && draft.reminderOffsetMinutes !== undefined,
      );
      setConflict(null);
    } catch {
      setError(
        "The plan could not be saved. Your changes are still here. Try again.",
      );
      setErrorField(null);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  function requestCancel() {
    if (busy) return;
    if (dirty) {
      setDiscard(true);
      return;
    }
    cancel();
  }
  function toggleDay(day: number) {
    const next = form.weekdays.includes(day)
      ? form.weekdays.filter((d) => d !== day)
      : [...form.weekdays, day].sort((a, b) => a - b);
    patch({ weekdays: next });
  }
  return (
    <Screen>
      <Heading>{title}</Heading>
      {move ? (
        <Body>{form.title}</Body>
      ) : (
        <Field
          label="Plan title"
          value={form.title}
          onChange={(value) => patch({ title: value })}
          placeholder="What would you like to plan?"
          maxLength={200}
          disabled={busy}
          inputRef={titleRef}
          error={errorField === "title" ? error : undefined}
        />
      )}
      {!fixedRepeat && !move ? (
        <Toggle
          label="Repeat"
          value={form.repeat}
          disabled={busy}
          onChange={(repeat) => {
            const day = validDay(form.day) ? form.day : today;
            patch(
              repeat
                ? {
                    repeat,
                    dated: true,
                    day,
                    weekdays: form.weekdays.length
                      ? form.weekdays
                      : [planWeekday(day)],
                  }
                : { repeat },
            );
          }}
        />
      ) : fixedRepeat ? (
        <Body>This occurrence only</Body>
      ) : null}
      {form.repeat && !fixedRepeat && !move ? (
        <View style={styles.field}>
          <Text style={styles.label}>Repeat on</Text>
          <View style={styles.days}>
            {weekdays.map((name, index) => {
              const selected = form.weekdays.includes(index);
              return (
                <Pressable
                  key={name}
                  accessibilityRole="button"
                  accessibilityLabel={name}
                  accessibilityState={{ selected, disabled: busy }}
                  disabled={busy}
                  onPress={() => toggleDay(index)}
                  style={({ pressed }) => [
                    styles.day,
                    selected && styles.selected,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[styles.dayText, selected && styles.selectedText]}
                  >
                    {selected ? "✓ " : ""}
                    {name.slice(0, 3)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {errorField === "repeat" ? <FieldError message={error} /> : null}
        </View>
      ) : null}
      {!form.repeat ? (
        <Toggle
          label="Set a date"
          value={form.dated}
          disabled={busy}
          onChange={(dated) => patch({ dated })}
        />
      ) : null}
      {form.dated ? (
        <>
          <PickerField
            label={form.repeat ? "Start date" : "Date"}
            value={formatDay(form.day)}
            mode="date"
            disabled={busy}
            onPress={() => {
              Keyboard.dismiss();
              setPicker("date");
            }}
            error={errorField === "day" ? error : undefined}
          />
          <PickerField
            label="Due time (optional)"
            value={
              typeof parseTime(form.time) === "number"
                ? formatTime(parseTime(form.time)!)
                : "Anytime"
            }
            mode="time"
            disabled={busy}
            onPress={() => {
              Keyboard.dismiss();
              setPicker("time");
            }}
            error={errorField === "time" ? error : undefined}
          />
          {form.time ? (
            <TextAction
              label="Set to Anytime"
              onPress={() => patch({ time: "" })}
              disabled={busy}
            />
          ) : null}
          {initial?.fixedZone &&
          initial.fixedZone !==
            Intl.DateTimeFormat().resolvedOptions().timeZone ? (
            <Body>
              The existing due time uses {initial.fixedZone}. Changing the date
              or time uses your current time zone.
            </Body>
          ) : null}
        </>
      ) : (
        <Body>Undated plans appear in Later.</Body>
      )}
      {picker && form.dated ? (
        <PlanPickerDialog
          mode={picker}
          value={picker === "date" ? form.day : form.time || "09:00"}
          onDismiss={() => setPicker(null)}
          onConfirm={(value) => {
            patch(picker === "date" ? { day: value } : { time: value });
            setPicker(null);
          }}
        />
      ) : null}
      {!move ? (
        <Toggle
          label="Promise"
          value={form.promise}
          onChange={(promise) => patch({ promise })}
          disabled={busy}
        />
      ) : null}
      {!move ? (
        <PlanPracticePicker
          value={form.practiceId}
          safety={safety}
          disabled={busy}
          onSelect={(practiceId) => patch({ practiceId })}
        />
      ) : null}
      {!move ? (
        <ReminderPicker
          choice={form.reminder}
          canUseRelative={
            form.dated &&
            typeof parseTime(form.time) === "number" &&
            validDay(form.day.trim())
          }
          disabled={busy}
          onSelect={(reminder) => {
            setRelativeSelected(reminder.kind === "relative");
            patch({ reminder });
          }}
        />
      ) : null}
      {initial?.reminderReviewRequired && form.reminder.kind !== "none" ? (
        <>
          <Body>
            Imported reminders stay off until you review and resume them.
          </Body>
          <TextAction
            label={resumeReviewed ? "Keep reminder off" : "Resume reminder"}
            disabled={busy}
            onPress={() => setResumeReviewed(!resumeReviewed)}
          />
        </>
      ) : null}
      {(move || !form.dated || !form.time) && form.reminder.kind !== "none" ? (
        <Body>
          {form.reminder.kind === "relative"
            ? "Removing the date or due time will remove the reminder."
            : "Removing the date will remove the saved reminder time."}
        </Body>
      ) : null}
      {form.reminder.kind === "relative"
        ? (() => {
            const time = form.dated ? parseTime(form.time) : null;
            let previewDay = form.dated ? form.day : null;
            if (
              previewDay &&
              form.repeat &&
              scope === undefined &&
              form.weekdays.length
            ) {
              try {
                previewDay = firstRepeatDay(previewDay, form.weekdays);
              } catch {
                previewDay = null;
              }
            }
            const fixed =
              form.day === initial?.day && time === initial?.time
                ? initial?.fixedInstant
                : undefined;
            const preview = reminderPreview(
              form.reminder,
              previewDay,
              time,
              fixed,
            );
            return preview ? <Body>Reminder: {preview}</Body> : null;
          })()
        : null}
      {form.reminder.kind === "legacy" ? (
        <Body>
          {reminderChoiceLabel(form.reminder)}. This saved time stays unchanged
          unless you replace or remove it.
        </Body>
      ) : null}
      {errorField === "reminder" ? <FieldError message={error} /> : null}
      {!move ? (
        <Body>Optional local reminders require Android permission.</Body>
      ) : null}
      {sourceLinked ? (
        <Body>Linked to a note · The original text stays private.</Body>
      ) : null}
      {error && !errorField ? <FieldError message={error} /> : null}
      {conflict ? (
        <Card>
          <Body>
            Another plan is at {formatTime(conflict.draft.time!)} on{" "}
            {formatDay(conflict.day)}.
          </Body>
          <Body>Keep this time or choose another time.</Body>
          <ActionButton
            label="Keep this time"
            onPress={() => void submit(true)}
            disabled={busy}
          />
          <TextAction
            label="Choose another time"
            onPress={() => setConflict(null)}
            disabled={busy}
          />
        </Card>
      ) : discard ? (
        <Card>
          <Body>Discard your changes?</Body>
          <ActionButton label="Discard changes" onPress={cancel} />
          <TextAction label="Keep editing" onPress={() => setDiscard(false)} />
        </Card>
      ) : (
        <>
          <ActionButton
            label={busy ? "Saving…" : move ? "Save move" : "Save plan"}
            onPress={() => void submit()}
            disabled={busy}
          />
          <TextAction label="Cancel" onPress={requestCancel} disabled={busy} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  label: { color: colors.text, fontFamily: fonts.strong, fontSize: 16 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 16,
    backgroundColor: colors.surface,
  },
  pickerField: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  pickerValue: {
    flexShrink: 1,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  toggle: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.base,
  },
  days: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  day: {
    minHeight: 48,
    minWidth: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.surface,
  },
  selected: { backgroundColor: colors.action, borderColor: colors.action },
  dayText: { color: colors.text, fontFamily: fonts.strong, fontSize: 16 },
  selectedText: { color: colors.onAction },
  pressed: { opacity: 0.75 },
  error: { color: colors.destructive, fontFamily: fonts.strong, fontSize: 16 },
});
