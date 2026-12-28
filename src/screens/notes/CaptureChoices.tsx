import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SymbolView } from "expo-symbols";
import { colors, fonts, radius, spacing } from "../../theme";

export function CaptureChoice({
  kind,
  onPress,
}: {
  kind: "plan" | "note";
  onPress: () => void;
}) {
  const title = kind === "plan" ? "Plan something" : "Save a note";
  const subtitle =
    kind === "plan"
      ? "A one-time action or routine"
      : "A detail or moment to remember";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={subtitle}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.icon}>
        <SymbolView
          name={
            kind === "plan"
              ? { ios: "clock", android: "schedule", web: "schedule" }
              : { ios: "note.text", android: "description", web: "description" }
          }
          size={24}
          tintColor={colors.action}
          accessible={false}
          importantForAccessibility="no"
        />
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      <SymbolView
        name={{
          ios: "chevron.right",
          android: "chevron_right",
          web: "chevron_right",
        }}
        size={20}
        tintColor={colors.muted}
        accessible={false}
        importantForAccessibility="no"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.control,
    backgroundColor: colors.mint,
    justifyContent: "center",
    alignItems: "center",
  },
  text: { flex: 1, gap: spacing.xs },
  title: { color: colors.text, fontFamily: fonts.strong, fontSize: 17 },
  subtitle: { color: colors.muted, fontFamily: fonts.body, fontSize: 16 },
  pressed: { opacity: 0.75 },
});
