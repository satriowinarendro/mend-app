import React, { useRef, useState } from "react";
import {
  Modal,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  FormTextInput as TextInput,
  KeyboardViewport,
  useSheetInsets,
  useSheetScroll,
} from "../../components/layout";
import { ActionButton, Body, Heading, TextAction } from "../../components/ui";
import {
  isReminderOffset,
  MAX_REMINDER_OFFSET_MINUTES,
  relativeReminderInstant,
} from "../../features/reminders/planReminder";
import { colors, fonts, radius, spacing } from "../../theme";

export type ReminderChoice =
  | { kind: "none" }
  | { kind: "relative"; minutes: number }
  | { kind: "legacy"; time: number };

const presets = [
  { label: "At due time", minutes: 0 },
  { label: "5 minutes before", minutes: 5 },
  { label: "10 minutes before", minutes: 10 },
  { label: "15 minutes before", minutes: 15 },
  { label: "30 minutes before", minutes: 30 },
  { label: "1 hour before", minutes: 60 },
  { label: "1 day before", minutes: 1440 },
];
const units = [
  { label: "Minutes", minutes: 1 },
  { label: "Hours", minutes: 60 },
  { label: "Days", minutes: 1440 },
  { label: "Weeks", minutes: 10080 },
];

function relativeLabel(minutes: number): string {
  const preset = presets.find((option) => option.minutes === minutes);
  if (preset) return preset.label;
  const unit = [...units]
    .reverse()
    .find((option) => minutes % option.minutes === 0);
  if (!unit) return `${minutes} minutes before`;
  const amount = minutes / unit.minutes;
  return `${amount} ${amount === 1 ? unit.label.slice(0, -1).toLowerCase() : unit.label.toLowerCase()} before`;
}

export function reminderChoiceLabel(choice: ReminderChoice): string {
  if (choice.kind === "none") return "No reminder";
  if (choice.kind === "legacy") {
    const time =
      String(Math.floor(choice.time / 60)).padStart(2, "0") +
      ":" +
      String(choice.time % 60).padStart(2, "0");
    return `Saved time · ${time}`;
  }
  return relativeLabel(choice.minutes);
}

export function reminderPreview(
  choice: ReminderChoice,
  day: string | null,
  time: number | null | undefined,
  fixedInstant?: number,
): string | null {
  if (choice.kind !== "relative" || time === undefined) return null;
  try {
    const instant = relativeReminderInstant(
      day,
      time,
      choice.minutes,
      fixedInstant,
    );
    return instant === null
      ? null
      : new Intl.DateTimeFormat(undefined, {
          weekday: "short",
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
        }).format(new Date(instant));
  } catch {
    return null;
  }
}

function RadioRow({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      aria-checked={selected}
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        selected && styles.selectedRow,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <View
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={[styles.radio, selected && styles.selectedRadio]}
      >
        {selected ? <View style={styles.radioDot} /> : null}
      </View>
      <Text style={styles.rowText}>{label}</Text>
    </Pressable>
  );
}

export function ReminderPicker({
  choice,
  canUseRelative,
  disabled,
  onSelect,
}: {
  choice: ReminderChoice;
  canUseRelative: boolean;
  disabled?: boolean;
  onSelect: (choice: ReminderChoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [amount, setAmount] = useState("1");
  const [unit, setUnit] = useState(60);
  const [error, setError] = useState("");
  const hasCustomDraft = useRef(false);
  const insets = useSheetInsets();
  const { attach, onScroll, onScrollBy, getViewport } = useSheetScroll();

  function openPicker() {
    Keyboard.dismiss();
    setCustom(false);
    setError("");
    setOpen(true);
  }
  function select(next: ReminderChoice) {
    Keyboard.dismiss();
    hasCustomDraft.current = false;
    onSelect(next);
    setOpen(false);
  }
  function startCustom() {
    if (hasCustomDraft.current) {
      setError("");
      setCustom(true);
      return;
    }
    if (choice.kind === "relative" && choice.minutes > 0) {
      const selectedUnit = [...units]
        .reverse()
        .find((u) => choice.minutes % u.minutes === 0)!;
      setUnit(selectedUnit.minutes);
      setAmount(String(choice.minutes / selectedUnit.minutes));
    } else {
      setUnit(60);
      setAmount("1");
    }
    hasCustomDraft.current = true;
    setError("");
    setCustom(true);
  }
  function applyCustom() {
    const minutes = Number(amount) * unit;
    if (
      !/^\d+$/.test(amount) ||
      Number(amount) < 1 ||
      !isReminderOffset(minutes) ||
      minutes > MAX_REMINDER_OFFSET_MINUTES
    ) {
      setError("Enter a whole number within 52 weeks.");
      return;
    }
    select({ kind: "relative", minutes });
  }
  const customSelected =
    choice.kind === "relative" &&
    !presets.some((p) => p.minutes === choice.minutes);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Reminder"
        accessibilityValue={{ text: reminderChoiceLabel(choice) }}
        accessibilityState={{ disabled: !!disabled }}
        disabled={disabled}
        onPress={openPicker}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <View style={styles.triggerText}>
          <Text style={styles.triggerLabel}>Reminder</Text>
          <Text style={styles.rowText}>{reminderChoiceLabel(choice)}</Text>
        </View>
        <Text accessible={false} style={styles.change}>
          ›
        </Text>
      </Pressable>
      <Modal
        statusBarTranslucent
        navigationBarTranslucent
        transparent
        visible={open}
        animationType="slide"
        onRequestClose={() => {
          Keyboard.dismiss();
          if (custom) setCustom(false);
          else setOpen(false);
        }}
      >
        <KeyboardViewport onScrollBy={onScrollBy} getViewport={getViewport}>
          <View style={[styles.backdrop, insets.backdrop]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close reminder picker"
              onPress={() => {
                Keyboard.dismiss();
                setOpen(false);
              }}
              style={StyleSheet.absoluteFill}
            />
            <View accessibilityViewIsModal style={[styles.sheet, insets.sheet]}>
              <View style={styles.handle} accessible={false} />
              <ScrollView
                ref={attach}
                onScroll={onScroll}
                scrollEventThrottle={16}
                keyboardShouldPersistTaps="handled"
                contentInsetAdjustmentBehavior="never"
                contentContainerStyle={styles.content}
              >
                <View style={styles.header}>
                  <Heading>
                    {custom ? "Custom reminder" : "Plan reminder"}
                  </Heading>
                  <TextAction
                    label="Close"
                    onPress={() => {
                      Keyboard.dismiss();
                      setOpen(false);
                    }}
                  />
                </View>
                {custom ? (
                  <>
                    <Body>
                      Choose how long before the due time to be reminded.
                    </Body>
                    <Text style={styles.triggerLabel}>Amount</Text>
                    <TextInput
                      accessibilityLabel="Amount"
                      keyboardType="number-pad"
                      value={amount}
                      onChangeText={(value) => {
                        setAmount(value);
                        setError("");
                      }}
                      style={styles.input}
                    />
                    <Text style={styles.triggerLabel}>Unit</Text>
                    <View style={styles.units}>
                      {units.map((option) => (
                        <RadioRow
                          key={option.label}
                          label={option.label}
                          selected={unit === option.minutes}
                          onPress={() => setUnit(option.minutes)}
                        />
                      ))}
                    </View>
                    {error ? (
                      <Body
                        accessibilityLiveRegion="polite"
                        style={styles.error}
                      >
                        {error}
                      </Body>
                    ) : null}
                    <ActionButton
                      label="Use custom reminder"
                      onPress={applyCustom}
                    />
                    <TextAction
                      label="Back to reminders"
                      onPress={() => {
                        Keyboard.dismiss();
                        setCustom(false);
                        setError("");
                      }}
                    />
                  </>
                ) : (
                  <>
                    <Body>
                      Choose when to be reminded before the plan is due.
                    </Body>
                    {!canUseRelative ? (
                      <Body>
                        Set a date and due time to choose a reminder before it.
                      </Body>
                    ) : null}
                    <RadioRow
                      label="No reminder"
                      selected={choice.kind === "none"}
                      onPress={() => select({ kind: "none" })}
                    />
                    {choice.kind === "legacy" ? (
                      <RadioRow
                        label={reminderChoiceLabel(choice)}
                        selected
                        onPress={() => select(choice)}
                      />
                    ) : null}
                    {presets.map((option) => (
                      <RadioRow
                        key={option.minutes}
                        label={option.label}
                        selected={
                          choice.kind === "relative" &&
                          choice.minutes === option.minutes
                        }
                        disabled={!canUseRelative}
                        onPress={() =>
                          select({ kind: "relative", minutes: option.minutes })
                        }
                      />
                    ))}
                    <RadioRow
                      label={
                        customSelected
                          ? `Custom · ${reminderChoiceLabel(choice)}`
                          : "Custom"
                      }
                      selected={customSelected}
                      disabled={!canUseRelative}
                      onPress={startCustom}
                    />
                  </>
                )}
              </ScrollView>
            </View>
          </View>
        </KeyboardViewport>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    minHeight: 56,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    padding: spacing.base,
    gap: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
  },
  triggerText: { flex: 1, minWidth: 0, gap: spacing.xs },
  triggerLabel: { color: colors.text, fontFamily: fonts.strong, fontSize: 16 },
  rowText: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 16,
    flexShrink: 1,
  },
  change: {
    color: colors.action,
    fontFamily: fonts.strong,
    fontSize: 16,
    flexShrink: 0,
  },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(23,60,56,0.35)",
  },
  sheet: {
    maxHeight: "90%",
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
  },
  handle: {
    height: 4,
    width: 40,
    borderRadius: 4,
    backgroundColor: colors.border,
    alignSelf: "center",
    marginTop: spacing.sm,
  },
  content: { paddingVertical: spacing.base, gap: spacing.sm },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  row: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  selectedRow: { borderColor: colors.action, backgroundColor: colors.mint },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.muted,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedRadio: { borderColor: colors.action },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.action,
  },
  units: { gap: spacing.sm },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    paddingHorizontal: spacing.base,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 16,
    backgroundColor: colors.surface,
  },
  error: { color: colors.destructive },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.55 },
});
