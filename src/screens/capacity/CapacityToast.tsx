import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts, spacing } from "../../theme";

export function CapacityToast({
  inTabs = false,
  onUndo,
}: {
  inTabs?: boolean;
  onUndo: () => void;
}) {
  const insets = useSafeAreaInsets();
  // Android native tabs already reserve their bottom inset for screen content.
  const bottomInset = inTabs && Platform.OS === "android" ? 0 : insets.bottom;
  return (
    <View
      pointerEvents="box-none"
      style={[styles.toast, { bottom: spacing.base + bottomInset }]}
    >
      <Text
        pointerEvents="none"
        accessibilityLiveRegion="polite"
        style={styles.text}
      >
        Saved to journal
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Undo last capacity entry"
        onPress={onUndo}
        style={({ pressed }) => [styles.action, pressed && styles.pressed]}
      >
        <Text style={styles.actionText}>Undo</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: "absolute",
    left: spacing.base,
    right: spacing.base,
    zIndex: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingLeft: spacing.base,
    paddingRight: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 15,
    backgroundColor: colors.snackbar,
    shadowColor: "#162020",
    shadowOpacity: 0.15,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.onAction,
    flexShrink: 1,
  },
  action: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: spacing.sm,
  },
  actionText: {
    fontFamily: fonts.strong,
    fontSize: 14,
    color: colors.snackbarAction,
  },
  pressed: { opacity: 0.72 },
});
