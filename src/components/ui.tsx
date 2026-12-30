import React, { type ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from "react-native";
import { colors, fonts, radius, spacing } from "../theme";
import { KeyboardScrollView, SafeAreaFrame } from "./layout";

export function Screen({
  children,
  safeTop = false,
}: {
  children: ReactNode;
  safeTop?: boolean;
}) {
  return (
    <SafeAreaFrame
      edges={
        safeTop
          ? ["top", "left", "right", "bottom"]
          : ["left", "right", "bottom"]
      }
      style={styles.screen}
    >
      <KeyboardScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="never"
      >
        {children}
      </KeyboardScrollView>
    </SafeAreaFrame>
  );
}

export function Heading({ children, ...props }: TextProps) {
  return (
    <Text
      {...props}
      accessibilityRole="header"
      style={[styles.heading, props.style]}
    >
      {children}
    </Text>
  );
}

export function Body({ children, ...props }: TextProps) {
  return (
    <Text {...props} style={[styles.body, props.style]}>
      {children}
    </Text>
  );
}

type ActionProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
};

export function ActionButton({
  label,
  onPress,
  disabled,
  accessibilityHint,
  style,
}: ActionProps & { style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        style,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

export function TextAction({
  label,
  onPress,
  disabled,
  accessibilityHint,
}: ActionProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.textAction,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={styles.textActionText}>{label}</Text>
    </Pressable>
  );
}

export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: {
    padding: spacing.lg,
    gap: spacing.base,
    paddingBottom: spacing.xl,
  },
  heading: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: 30,
    lineHeight: 40,
  },
  body: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
  },
  action: {
    minHeight: 48,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.action,
    borderRadius: radius.control,
    borderCurve: "continuous",
  },
  actionText: {
    color: colors.onAction,
    fontFamily: fonts.strong,
    fontSize: 16,
    textAlign: "center",
  },
  textAction: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    justifyContent: "center",
    alignItems: "center",
  },
  textActionText: {
    color: colors.action,
    fontFamily: fonts.strong,
    fontSize: 16,
    textAlign: "center",
  },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.5 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.base,
    gap: spacing.md,
  },
});
