import React, { useState } from "react";
import { DateTimePicker } from "@expo/ui/community/datetime-picker";
import { Modal, Platform, View, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActionButton, Body, TextAction } from "../../components/ui";
import { colors, spacing } from "../../theme";
import {
  pickerDate,
  pickerDay,
  pickerTime,
  pickerTimeText,
} from "./planPickerValues";

export type PlanPickerDialogProps = {
  mode: "date" | "time";
  value: string;
  onConfirm: (value: string) => void;
  onDismiss: () => void;
};

export function PlanPickerDialog({
  mode,
  value,
  onConfirm,
  onDismiss,
}: PlanPickerDialogProps) {
  const [selection, setSelection] = useState(value);
  const insets = useSafeAreaInsets();
  const date = mode === "date" ? pickerDate(selection) : pickerTime(selection);
  const bounds =
    mode === "date"
      ? {
          minimumDate: pickerDate("1900-01-01"),
          maximumDate: pickerDate("9998-12-31"),
        }
      : {};
  function selected(date: Date) {
    return mode === "date" ? pickerDay(date) : pickerTimeText(date);
  }

  // Android opens a native dialog on mount and confirms or dismisses it.
  if (Platform.OS !== "ios") {
    return (
      <DateTimePicker
        mode={mode}
        value={date}
        presentation="dialog"
        {...bounds}
        onValueChange={(_event, next) => onConfirm(selected(next))}
        onDismiss={onDismiss}
      />
    );
  }

  // On iOS the picker is inline, so keep changes local until confirmed.
  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={onDismiss}
    >
      <View
        style={[
          styles.overlay,
          {
            paddingTop: Math.max(insets.top, spacing.lg),
            paddingBottom: Math.max(insets.bottom, spacing.lg),
            paddingLeft: Math.max(insets.left, spacing.lg),
            paddingRight: Math.max(insets.right, spacing.lg),
          },
        ]}
      >
        <View style={styles.dialog} accessibilityViewIsModal>
          <Body>{mode === "date" ? "Choose a date" : "Choose a due time"}</Body>
          <DateTimePicker
            mode={mode}
            value={date}
            {...bounds}
            onValueChange={(_event, next) => setSelection(selected(next))}
          />
          <ActionButton label="Confirm" onPress={() => onConfirm(selection)} />
          <TextAction label="Cancel" onPress={onDismiss} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "center",
    padding: spacing.lg,
  },
  dialog: {
    backgroundColor: colors.surface,
    padding: spacing.base,
    gap: spacing.base,
  },
});
