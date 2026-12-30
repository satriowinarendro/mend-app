import React from "react";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius, spacing } from "../../theme";
import { ActionButton } from "../../components/ui";

export const todayIcons: Record<string, SymbolViewProps["name"]> = {
  journal: { ios: "square.and.pencil", android: "edit_note", web: "edit_note" },
  calendar: {
    ios: "calendar",
    android: "calendar_month",
    web: "calendar_month",
  },
  chevron: {
    ios: "chevron.right",
    android: "chevron_right",
    web: "chevron_right",
  },
  bell: {
    ios: "bell",
    android: "notifications_none",
    web: "notifications_none",
  },
  clock: { ios: "clock", android: "schedule", web: "schedule" },
  checklist: { ios: "checklist", android: "checklist", web: "checklist" },
};

export function TodayQuietAction({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.quietAction, pressed && styles.pressed]}
    >
      <Text style={styles.quietText}>{label}</Text>
    </Pressable>
  );
}

export function TodayCheckInAction({
  primary,
  onPress,
}: {
  primary: boolean;
  onPress: () => void;
}) {
  return primary ? (
    <ActionButton label="Quick check-in" onPress={onPress} />
  ) : (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Quick check-in"
      onPress={onPress}
      style={({ pressed }) => [styles.checkIn, pressed && styles.pressed]}
    >
      <TodaySymbol name="checklist" />
      <Text style={styles.actionText}>Quick check-in</Text>
    </Pressable>
  );
}

export function TodaySymbol({
  name,
  muted = false,
}: {
  name: keyof typeof todayIcons;
  muted?: boolean;
}) {
  return (
    <SymbolView
      name={todayIcons[name]}
      size={20}
      tintColor={muted ? colors.muted : colors.action}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}

export function TodayReflect({
  openJournal,
  openWeek,
}: {
  openJournal?: () => void;
  openWeek: () => void;
}) {
  const actions = [
    ...(openJournal
      ? [{ label: "Today’s journal", icon: "journal", onPress: openJournal }]
      : []),
    { label: "Review my week", icon: "calendar", onPress: openWeek },
  ];
  return (
    <View style={styles.reflect}>
      <Text accessibilityRole="header" style={styles.heading}>
        Reflect
      </Text>
      <View style={styles.rows}>
        {actions.map(({ label, icon, onPress }, index) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={onPress}
            style={({ pressed }) => [
              styles.row,
              index > 0 && styles.divider,
              pressed && styles.pressed,
            ]}
          >
            <TodaySymbol name={icon} />
            <Text style={styles.rowText}>{label}</Text>
            <TodaySymbol name="chevron" muted />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  quietAction: {
    minHeight: 48,
    justifyContent: "center",
    paddingVertical: spacing.xs,
    flexShrink: 1,
  },
  actionText: { color: colors.action, fontFamily: fonts.strong, fontSize: 16 },
  quietText: {
    color: colors.action,
    fontFamily: fonts.strong,
    fontSize: 14,
    flexShrink: 1,
  },
  checkIn: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
  },
  reflect: { gap: spacing.sm },
  heading: { color: colors.text, fontFamily: fonts.strong, fontSize: 20 },
  rows: {
    borderRadius: radius.card,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  row: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  rowText: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.strong,
    fontSize: 16,
  },
  pressed: { opacity: 0.75 },
});
