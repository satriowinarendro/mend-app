import React, { useState } from "react";
import {
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Heading, TextAction } from "../../components/ui";
import {
  browsePractices,
  canBrowsePractice,
  getPractice,
  type Safety,
} from "../../features/practices/catalog";
import { colors, fonts, radius, spacing } from "../../theme";

// A missing or stale safety snapshot must never reveal a connection practice.
export const restrictedPracticeSafety: Safety = {
  contactPaused: true,
  fullPaused: true,
  rest: true,
};

export function linkedPracticeLabel(
  id: string | null | undefined,
  safety: Safety,
) {
  if (!id) return "None";
  const practice = getPractice(id);
  if (!practice) return "Practice unavailable";
  return canBrowsePractice(practice, safety)
    ? practice.label
    : "Practice hidden while paused";
}

export function PlanPracticePicker({
  value,
  safety = restrictedPracticeSafety,
  disabled,
  onSelect,
}: {
  value: string | null;
  safety?: Safety;
  disabled?: boolean;
  onSelect: (id: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  function close() {
    setOpen(false);
  }
  function select(id: string | null) {
    onSelect(id);
    close();
  }
  function row(label: string, id: string | null) {
    const selected = value === id;
    return (
      <Pressable
        key={id ?? "none"}
        accessibilityRole="radio"
        accessibilityLabel={label}
        aria-checked={selected}
        accessibilityState={{ checked: selected }}
        onPress={() => select(id)}
        style={({ pressed }) => [
          styles.row,
          selected && styles.selected,
          pressed && styles.pressed,
        ]}
      >
        <View
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[styles.radio, selected && styles.selectedRadio]}
        >
          {selected ? <View style={styles.dot} /> : null}
        </View>
        <Text style={styles.text}>{label}</Text>
      </Pressable>
    );
  }
  const label = linkedPracticeLabel(value, safety);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Link to a practice"
        accessibilityValue={{ text: label }}
        accessibilityState={{ disabled: !!disabled }}
        disabled={disabled}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <View style={styles.triggerText}>
          <Text style={styles.label}>Link to a practice</Text>
          <Text style={styles.text}>{label}</Text>
        </View>
        <Text accessible={false} style={styles.chevron}>
          ›
        </Text>
      </Pressable>
      <Modal
        statusBarTranslucent
        navigationBarTranslucent
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={close}
      >
        <View style={[styles.backdrop, { paddingTop: insets.top }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close practice picker"
            onPress={close}
            style={StyleSheet.absoluteFill}
          />
          <View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              {
                paddingBottom: Math.max(insets.bottom, spacing.base),
                paddingLeft: insets.left,
                paddingRight: insets.right,
              },
            ]}
          >
            <ScrollView
              contentInsetAdjustmentBehavior="never"
              contentContainerStyle={styles.content}
            >
              <View style={styles.header}>
                <Heading>Link to a practice</Heading>
                <TextAction label="Close" onPress={close} />
              </View>
              {row("None", null)}
              {browsePractices("", safety).map((practice) =>
                row(practice.label, practice.id),
              )}
            </ScrollView>
          </View>
        </View>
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
  label: { color: colors.text, fontFamily: fonts.strong, fontSize: 16 },
  text: { flex: 1, color: colors.text, fontFamily: fonts.body, fontSize: 16 },
  chevron: { color: colors.action, fontFamily: fonts.strong, fontSize: 20 },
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
  content: { padding: spacing.base, gap: spacing.sm },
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
  selected: { borderColor: colors.action, backgroundColor: colors.mint },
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
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.action,
  },
  pressed: { opacity: 0.75 },
});
