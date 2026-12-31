import React, { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ViewInstance,
} from "react-native";
import { useSheetInsets } from "../components/layout";
import { Heading, TextAction } from "../components/ui";
import { colors, radius, spacing } from "../theme";

export interface PracticeSheetProps extends React.PropsWithChildren {
  title: string;
  visible: boolean;
  onClose: () => void;
  returnFocusRef?: React.RefObject<ViewInstance | null>;
}

export function PracticeSheet({
  title,
  visible,
  onClose,
  children,
  returnFocusRef,
}: PracticeSheetProps) {
  const insets = useSheetInsets();
  const wasVisible = useRef(visible);

  useEffect(() => {
    if (visible) {
      Keyboard.dismiss();
      wasVisible.current = true;
      return;
    }
    if (!wasVisible.current) return;
    wasVisible.current = false;
    const timer = setTimeout(() => {
      const target = returnFocusRef?.current;
      if (!target) return;
      if (Platform.OS === "web") {
        const webTarget = target as unknown as {
          focus?: () => void;
          getNode?: () => { focus?: () => void } | null;
        };
        webTarget.getNode?.()?.focus?.();
        webTarget.focus?.();
        return;
      }
      const tag = findNodeHandle(target);
      if (typeof tag === "number") {
        void AccessibilityInfo.setAccessibilityFocus(tag);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [returnFocusRef, visible]);

  return (
    <Modal
      animationType="slide"
      navigationBarTranslucent
      onRequestClose={onClose}
      statusBarTranslucent
      transparent
      visible={visible}
    >
      <View style={[styles.backdrop, insets.backdrop]}>
        <Pressable
          accessible={false}
          accessibilityElementsHidden
          aria-hidden={true}
          importantForAccessibility="no"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View accessibilityViewIsModal style={[styles.sheet, insets.sheet]}>
          <ScrollView
            contentContainerStyle={styles.content}
            contentInsetAdjustmentBehavior="never"
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.header}>
              <Heading style={styles.heading}>{title}</Heading>
              <TextAction label="Close" onPress={onClose} />
            </View>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
  content: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.base,
    gap: spacing.md,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  heading: { flexShrink: 1 },
});
